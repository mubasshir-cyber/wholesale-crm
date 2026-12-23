import crypto from "crypto";
import { SHEET_TABS } from "@/config/constants";
import { getNowISO, normalizeSheetDate } from "@/lib/date-utils";
import { normalizeProductName, roundCurrency } from "@/lib/utils";
import {
  appendSheetRow,
  readSheetRows,
  updateSheetRow,
  withWriteLock,
} from "@/lib/google-sheets/client";
import { listPurchases } from "@/lib/google-sheets/purchases";
import { recordAuditLog } from "@/lib/google-sheets/audit";
import type { Sale, SaleInput } from "@/types/sale";

export class BalanceExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BalanceExceededError";
  }
}

function parseBool(val: string | undefined): boolean {
  if (!val) return false;
  const v = val.trim().toLowerCase();
  return v === "true" || v === "1" || v === "yes";
}

function rowToSale(row: string[]): Sale {
  const totalAmount = Number(row[5] ?? 0) || 0;
  const customerName = row[10] ?? "";
  const paidAmount = Number(row[11] ?? 0) || 0;
  const hasStoredBalance = row[12] !== undefined && row[12] !== "";
  const balanceAmount = hasStoredBalance
    ? Number(row[12] ?? 0) || 0
    : customerName
      ? roundCurrency(Math.max(0, totalAmount - paidAmount))
      : 0;

  return {
    sale_id: row[0] ?? "",
    date: normalizeSheetDate(row[1] ?? ""),
    product_name: row[2] ?? "",
    sale_rate: Number(row[3] ?? 0) || 0,
    pcs: Number(row[4] ?? 0) || 0,
    total_amount: totalAmount,
    notes: row[6] ?? "",
    created_at: row[7] ?? "",
    updated_at: row[8] ?? "",
    is_deleted: parseBool(row[9]),
    customer_name: customerName,
    paid_amount: paidAmount,
    balance_amount: balanceAmount,
    shop: (row[13] ?? "").trim() || "Shop 1",
  };
}

function saleToRow(s: Sale): (string | number | boolean)[] {
  return [
    s.sale_id,
    s.date,
    s.product_name,
    s.sale_rate,
    s.pcs,
    s.total_amount,
    s.notes,
    s.created_at,
    s.updated_at,
    s.is_deleted,
    s.customer_name,
    s.paid_amount,
    s.balance_amount,
    s.shop,
  ];
}

export async function getAvailableBalancePcs(
  excludeSaleId?: string,
  shop?: string
): Promise<{
  totalPurchasedPcs: number;
  totalSoldPcs: number;
  balancePcs: number;
}> {
  const [purchases, sales] = await Promise.all([listPurchases(), listSales()]);
  const targetShop = shop?.trim();
  const totalPurchasedPcs = purchases
    .filter((p) => !targetShop || p.shop === targetShop)
    .reduce((sum, p) => sum + p.pcs, 0);
  const totalSoldPcs = sales
    .filter((s) => (!excludeSaleId || s.sale_id !== excludeSaleId) && (!targetShop || s.shop === targetShop))
    .reduce((sum, s) => sum + s.pcs, 0);
  return {
    totalPurchasedPcs,
    totalSoldPcs,
    balancePcs: totalPurchasedPcs - totalSoldPcs,
  };
}

export async function listSales(options?: {
  startDate?: string;
  endDate?: string;
  includeDeleted?: boolean;
}): Promise<Sale[]> {
  const rows = await readSheetRows(SHEET_TABS.SALES);
  let items = rows
    .filter((r) => r[0])
    .map(rowToSale);

  if (!options?.includeDeleted) {
    items = items.filter((item) => !item.is_deleted);
  }
  if (options?.startDate) {
    items = items.filter((item) => item.date >= options.startDate!);
  }
  if (options?.endDate) {
    items = items.filter((item) => item.date <= options.endDate!);
  }

  return items.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.created_at.localeCompare(a.created_at);
  });
}

export async function getSaleById(saleId: string): Promise<Sale | null> {
  const rows = await readSheetRows(SHEET_TABS.SALES);
  const found = rows.find((r) => r[0] === saleId);
  if (!found) return null;
  const item = rowToSale(found);
  return item.is_deleted ? null : item;
}

export async function createSale(
  input: SaleInput,
  advanceAvailable = 0
): Promise<Sale> {
  return withWriteLock(async () => {
    const rate = roundCurrency(input.sale_rate);
    const pcs = Math.round(input.pcs);
    const targetShop = (input.shop ?? "").trim() || "Shop 1";

    const { balancePcs } = await getAvailableBalancePcs(undefined, targetShop);
    if (pcs > balancePcs) {
      throw new BalanceExceededError(
        `Sale quantity (${pcs} PCS) cannot exceed ${targetShop} balance (${Math.max(0, balancePcs)} PCS).`
      );
    }

    const now = getNowISO();
    const total = roundCurrency(rate * pcs);
    const customerName = (input.customer_name ?? "").trim();
    const paidAmount = roundCurrency(input.paid_amount ?? 0);
    const balanceAmount = customerName
      ? roundCurrency(Math.max(0, total - advanceAvailable - paidAmount))
      : 0;

    const record: Sale = {
      sale_id: crypto.randomUUID(),
      date: input.date,
      product_name: normalizeProductName(input.product_name),
      sale_rate: rate,
      pcs,
      total_amount: total,
      notes: (input.notes ?? "").trim(),
      customer_name: customerName,
      paid_amount: paidAmount,
      balance_amount: balanceAmount,
      shop: targetShop,
      created_at: now,
      updated_at: now,
      is_deleted: false,
    };

    await appendSheetRow(SHEET_TABS.SALES, saleToRow(record));
    await recordAuditLog({
      action: "CREATE",
      module: "Sales",
      recordId: record.sale_id,
      newValues: record,
    });

    return record;
  });
}

export async function updateSale(
  saleId: string,
  input: SaleInput
): Promise<Sale | null> {
  return withWriteLock(async () => {
    const rows = await readSheetRows(SHEET_TABS.SALES);
    const index = rows.findIndex((r) => r[0] === saleId);
    if (index === -1) return null;

    const existing = rowToSale(rows[index]);
    if (existing.is_deleted) return null;

    const rate = roundCurrency(input.sale_rate);
    const pcs = Math.round(input.pcs);
    const targetShop =
      input.shop !== undefined ? input.shop.trim() || "Shop 1" : existing.shop;

    const { balancePcs } = await getAvailableBalancePcs(saleId, targetShop);
    if (pcs > balancePcs) {
      throw new BalanceExceededError(
        `Sale quantity (${pcs} PCS) cannot exceed ${targetShop} balance (${Math.max(0, balancePcs)} PCS).`
      );
    }

    const totalAmount = roundCurrency(rate * pcs);
    const customerName =
      input.customer_name !== undefined
        ? input.customer_name.trim()
        : existing.customer_name;
    const paidAmount =
      input.paid_amount !== undefined
        ? roundCurrency(input.paid_amount)
        : existing.paid_amount;
    const balanceAmount = customerName
      ? roundCurrency(Math.max(0, totalAmount - paidAmount))
      : 0;

    const updated: Sale = {
      ...existing,
      date: input.date,
      product_name: normalizeProductName(input.product_name),
      sale_rate: rate,
      pcs,
      total_amount: totalAmount,
      notes: (input.notes ?? "").trim(),
      customer_name: customerName,
      paid_amount: paidAmount,
      balance_amount: balanceAmount,
      shop: targetShop,
      updated_at: getNowISO(),
    };

    await updateSheetRow(SHEET_TABS.SALES, index + 2, saleToRow(updated));
    await recordAuditLog({
      action: "UPDATE",
      module: "Sales",
      recordId: saleId,
      oldValues: existing,
      newValues: updated,
    });

    return updated;
  });
}

export async function softDeleteSale(saleId: string): Promise<boolean> {
  return withWriteLock(async () => {
    const rows = await readSheetRows(SHEET_TABS.SALES);
    const index = rows.findIndex((r) => r[0] === saleId);
    if (index === -1) return false;

    const existing = rowToSale(rows[index]);
    if (existing.is_deleted) return false;

    const deleted: Sale = {
      ...existing,
      updated_at: getNowISO(),
      is_deleted: true,
    };

    await updateSheetRow(SHEET_TABS.SALES, index + 2, saleToRow(deleted));
    await recordAuditLog({
      action: "DELETE",
      module: "Sales",
      recordId: saleId,
      oldValues: existing,
      newValues: deleted,
    });

    return true;
  });
}
