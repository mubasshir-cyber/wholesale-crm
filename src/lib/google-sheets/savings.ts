import crypto from "crypto";
import { SHEET_TABS } from "@/config/constants";
import { getNowISO, normalizeSheetDate } from "@/lib/date-utils";
import { roundCurrency } from "@/lib/utils";
import {
  appendSheetRow,
  readSheetRows,
  updateSheetRow,
  withWriteLock,
} from "@/lib/google-sheets/client";
import { recordAuditLog } from "@/lib/google-sheets/audit";
import type { Saving, SavingEntryType, SavingInput } from "@/types/saving";

function parseBool(val: string | undefined): boolean {
  if (!val) return false;
  const v = val.trim().toLowerCase();
  return v === "true" || v === "1" || v === "yes";
}

function rowToSaving(row: string[]): Saving {
  const entryType: SavingEntryType =
    row[2] === "withdrawal" ? "withdrawal" : "deposit";
  return {
    saving_id: row[0] ?? "",
    date: normalizeSheetDate(row[1] ?? ""),
    entry_type: entryType,
    account_name: row[3] ?? "",
    amount: Number(row[4] ?? 0) || 0,
    notes: row[5] ?? "",
    created_at: row[6] ?? "",
    updated_at: row[7] ?? "",
    is_deleted: parseBool(row[8]),
    shop: (row[9] ?? "").trim() || "Shop 1",
  };
}

function savingToRow(s: Saving): (string | number | boolean)[] {
  return [
    s.saving_id,
    s.date,
    s.entry_type,
    s.account_name,
    s.amount,
    s.notes,
    s.created_at,
    s.updated_at,
    s.is_deleted,
    s.shop,
  ];
}

export async function listSavings(options?: {
  startDate?: string;
  endDate?: string;
  includeDeleted?: boolean;
}): Promise<Saving[]> {
  const rows = await readSheetRows(SHEET_TABS.SAVINGS);
  let items = rows
    .filter((r) => r[0])
    .map(rowToSaving);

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

export async function createSaving(input: SavingInput): Promise<Saving> {
  return withWriteLock(async () => {
    const now = getNowISO();
    const record: Saving = {
      saving_id: crypto.randomUUID(),
      date: input.date,
      entry_type: input.entry_type,
      account_name: (input.account_name ?? "").trim(),
      amount: roundCurrency(input.amount),
      notes: (input.notes ?? "").trim(),
      shop: (input.shop ?? "").trim() || "Shop 1",
      created_at: now,
      updated_at: now,
      is_deleted: false,
    };

    await appendSheetRow(SHEET_TABS.SAVINGS, savingToRow(record));
    await recordAuditLog({
      action: "CREATE",
      module: "Savings",
      recordId: record.saving_id,
      newValues: record,
    });

    return record;
  });
}

export async function updateSaving(
  savingId: string,
  input: SavingInput
): Promise<Saving | null> {
  return withWriteLock(async () => {
    const rows = await readSheetRows(SHEET_TABS.SAVINGS);
    const index = rows.findIndex((r) => r[0] === savingId);
    if (index === -1) return null;

    const existing = rowToSaving(rows[index]);
    if (existing.is_deleted) return null;

    const updated: Saving = {
      ...existing,
      date: input.date,
      entry_type: input.entry_type,
      account_name: (input.account_name ?? "").trim(),
      amount: roundCurrency(input.amount),
      notes: (input.notes ?? "").trim(),
      shop: input.shop !== undefined ? input.shop.trim() || "Shop 1" : existing.shop,
      updated_at: getNowISO(),
    };

    await updateSheetRow(SHEET_TABS.SAVINGS, index + 2, savingToRow(updated));
    await recordAuditLog({
      action: "UPDATE",
      module: "Savings",
      recordId: savingId,
      oldValues: existing,
      newValues: updated,
    });

    return updated;
  });
}

export async function softDeleteSaving(savingId: string): Promise<boolean> {
  return withWriteLock(async () => {
    const rows = await readSheetRows(SHEET_TABS.SAVINGS);
    const index = rows.findIndex((r) => r[0] === savingId);
    if (index === -1) return false;

    const existing = rowToSaving(rows[index]);
    if (existing.is_deleted) return false;

    const deleted: Saving = {
      ...existing,
      updated_at: getNowISO(),
      is_deleted: true,
    };

    await updateSheetRow(SHEET_TABS.SAVINGS, index + 2, savingToRow(deleted));
    await recordAuditLog({
      action: "DELETE",
      module: "Savings",
      recordId: savingId,
      oldValues: existing,
      newValues: deleted,
    });

    return true;
  });
}
