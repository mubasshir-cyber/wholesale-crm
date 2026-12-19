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
import type { Expense, ExpenseInput } from "@/types/expense";

function parseBool(val: string | undefined): boolean {
  if (!val) return false;
  const v = val.trim().toLowerCase();
  return v === "true" || v === "1" || v === "yes";
}

function rowToExpense(row: string[]): Expense {
  return {
    expense_id: row[0] ?? "",
    date: normalizeSheetDate(row[1] ?? ""),
    category: row[2] ?? "",
    description: row[3] ?? "",
    amount: Number(row[4] ?? 0) || 0,
    payment_method: row[5] ?? "",
    notes: row[6] ?? "",
    created_at: row[7] ?? "",
    updated_at: row[8] ?? "",
    is_deleted: parseBool(row[9]),
    shop: (row[10] ?? "").trim() || "Shop 1",
  };
}

function expenseToRow(e: Expense): (string | number | boolean)[] {
  return [
    e.expense_id,
    e.date,
    e.category,
    e.description,
    e.amount,
    e.payment_method,
    e.notes,
    e.created_at,
    e.updated_at,
    e.is_deleted,
    e.shop,
  ];
}

export async function listExpenses(options?: {
  startDate?: string;
  endDate?: string;
  includeDeleted?: boolean;
}): Promise<Expense[]> {
  const rows = await readSheetRows(SHEET_TABS.EXPENSES);
  let items = rows
    .filter((r) => r[0])
    .map(rowToExpense);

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

export async function getExpenseById(expenseId: string): Promise<Expense | null> {
  const rows = await readSheetRows(SHEET_TABS.EXPENSES);
  const found = rows.find((r) => r[0] === expenseId);
  if (!found) return null;
  const item = rowToExpense(found);
  return item.is_deleted ? null : item;
}

export async function createExpense(input: ExpenseInput): Promise<Expense> {
  return withWriteLock(async () => {
    const now = getNowISO();
    const record: Expense = {
      expense_id: crypto.randomUUID(),
      date: input.date,
      category: input.category.trim(),
      description: input.description.trim(),
      amount: roundCurrency(input.amount),
      payment_method: (input.payment_method ?? "").trim(),
      notes: (input.notes ?? "").trim(),
      shop: (input.shop ?? "").trim() || "Shop 1",
      created_at: now,
      updated_at: now,
      is_deleted: false,
    };

    await appendSheetRow(SHEET_TABS.EXPENSES, expenseToRow(record));
    await recordAuditLog({
      action: "CREATE",
      module: "Expenses",
      recordId: record.expense_id,
      newValues: record,
    });

    return record;
  });
}

export async function updateExpense(
  expenseId: string,
  input: ExpenseInput
): Promise<Expense | null> {
  return withWriteLock(async () => {
    const rows = await readSheetRows(SHEET_TABS.EXPENSES);
    const index = rows.findIndex((r) => r[0] === expenseId);
    if (index === -1) return null;

    const existing = rowToExpense(rows[index]);
    if (existing.is_deleted) return null;

    const updated: Expense = {
      ...existing,
      date: input.date,
      category: input.category.trim(),
      description: input.description.trim(),
      amount: roundCurrency(input.amount),
      payment_method: (input.payment_method ?? "").trim(),
      notes: (input.notes ?? "").trim(),
      shop: input.shop !== undefined ? input.shop.trim() || "Shop 1" : existing.shop,
      updated_at: getNowISO(),
    };

    await updateSheetRow(SHEET_TABS.EXPENSES, index + 2, expenseToRow(updated));
    await recordAuditLog({
      action: "UPDATE",
      module: "Expenses",
      recordId: expenseId,
      oldValues: existing,
      newValues: updated,
    });

    return updated;
  });
}

export async function softDeleteExpense(expenseId: string): Promise<boolean> {
  return withWriteLock(async () => {
    const rows = await readSheetRows(SHEET_TABS.EXPENSES);
    const index = rows.findIndex((r) => r[0] === expenseId);
    if (index === -1) return false;

    const existing = rowToExpense(rows[index]);
    if (existing.is_deleted) return false;

    const deleted: Expense = {
      ...existing,
      updated_at: getNowISO(),
      is_deleted: true,
    };

    await updateSheetRow(SHEET_TABS.EXPENSES, index + 2, expenseToRow(deleted));
    await recordAuditLog({
      action: "DELETE",
      module: "Expenses",
      recordId: expenseId,
      oldValues: existing,
      newValues: deleted,
    });

    return true;
  });
}
