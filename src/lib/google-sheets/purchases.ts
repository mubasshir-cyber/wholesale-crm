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
import { recordAuditLog } from "@/lib/google-sheets/audit";
import type { Purchase, PurchaseInput } from "@/types/purchase";

function parseBool(val: string | undefined): boolean {
  if (!val) return false;
  const v = val.trim().toLowerCase();
  return v === "true" || v === "1" || v === "yes";
}

function rowToPurchase(row: string[]): Purchase {
  return {
    purchase_id: row[0] ?? "",
    date: normalizeSheetDate(row[1] ?? ""),
    product_name: row[2] ?? "",
    purchase_rate: Number(row[3] ?? 0) || 0,
    pcs: Number(row[4] ?? 0) || 0,
    total_amount: Number(row[5] ?? 0) || 0,
    notes: row[6] ?? "",
    created_at: row[7] ?? "",
    updated_at: row[8] ?? "",
    is_deleted: parseBool(row[9]),
  };
}

function purchaseToRow(p: Purchase): (string | number | boolean)[] {
  return [
    p.purchase_id,
    p.date,
    p.product_name,
    p.purchase_rate,
    p.pcs,
    p.total_amount,
    p.notes,
    p.created_at,
    p.updated_at,
    p.is_deleted,
  ];
}

export async function listPurchases(options?: {
  startDate?: string;
  endDate?: string;
  includeDeleted?: boolean;
}): Promise<Purchase[]> {
  const rows = await readSheetRows(SHEET_TABS.PURCHASES);
  let items = rows
    .filter((r) => r[0])
    .map(rowToPurchase);

  if (!options?.includeDeleted) {
    items = items.filter((item) => !item.is_deleted);
  }
  if (options?.startDate) {
    items = items.filter((item) => item.date >= options.startDate!);
  }
  if (options?.endDate) {
    items = items.filter((item) => item.date <= options.endDate!);
  }

  // Default newest first
  return items.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.created_at.localeCompare(a.created_at);
  });
}

export async function getPurchaseById(purchaseId: string): Promise<Purchase | null> {
  const rows = await readSheetRows(SHEET_TABS.PURCHASES);
  const found = rows.find((r) => r[0] === purchaseId);
  if (!found) return null;
  const item = rowToPurchase(found);
  return item.is_deleted ? null : item;
}

export async function createPurchase(input: PurchaseInput): Promise<Purchase> {
  return withWriteLock(async () => {
    const now = getNowISO();
    const rate = roundCurrency(input.purchase_rate);
    const pcs = Math.round(input.pcs);
    const total = roundCurrency(rate * pcs);

    const record: Purchase = {
      purchase_id: crypto.randomUUID(),
      date: input.date,
      product_name: normalizeProductName(input.product_name),
      purchase_rate: rate,
      pcs,
      total_amount: total,
      notes: (input.notes ?? "").trim(),
      created_at: now,
      updated_at: now,
      is_deleted: false,
    };

    await appendSheetRow(SHEET_TABS.PURCHASES, purchaseToRow(record));
    await recordAuditLog({
      action: "CREATE",
      module: "Purchases",
      recordId: record.purchase_id,
      newValues: record,
    });

    return record;
  });
}

export async function updatePurchase(
  purchaseId: string,
  input: PurchaseInput
): Promise<Purchase | null> {
  return withWriteLock(async () => {
    const rows = await readSheetRows(SHEET_TABS.PURCHASES);
    const index = rows.findIndex((r) => r[0] === purchaseId);
    if (index === -1) return null;

    const existing = rowToPurchase(rows[index]);
    if (existing.is_deleted) return null;

    const rate = roundCurrency(input.purchase_rate);
    const pcs = Math.round(input.pcs);
    const updated: Purchase = {
      ...existing,
      date: input.date,
      product_name: normalizeProductName(input.product_name),
      purchase_rate: rate,
      pcs,
      total_amount: roundCurrency(rate * pcs),
      notes: (input.notes ?? "").trim(),
      updated_at: getNowISO(),
    };

    // Sheet row number is index + 2 (1-indexed + 1 header row)
    await updateSheetRow(SHEET_TABS.PURCHASES, index + 2, purchaseToRow(updated));
    await recordAuditLog({
      action: "UPDATE",
      module: "Purchases",
      recordId: purchaseId,
      oldValues: existing,
      newValues: updated,
    });

    return updated;
  });
}

export async function softDeletePurchase(purchaseId: string): Promise<boolean> {
  return withWriteLock(async () => {
    const rows = await readSheetRows(SHEET_TABS.PURCHASES);
    const index = rows.findIndex((r) => r[0] === purchaseId);
    if (index === -1) return false;

    const existing = rowToPurchase(rows[index]);
    if (existing.is_deleted) return false;

    const deleted: Purchase = {
      ...existing,
      updated_at: getNowISO(),
      is_deleted: true,
    };

    await updateSheetRow(SHEET_TABS.PURCHASES, index + 2, purchaseToRow(deleted));
    await recordAuditLog({
      action: "DELETE",
      module: "Purchases",
      recordId: purchaseId,
      oldValues: existing,
      newValues: deleted,
    });

    return true;
  });
}
