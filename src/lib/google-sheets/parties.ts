import crypto from "crypto";
import { SHEET_TABS } from "@/config/constants";
import { getNowISO, normalizeSheetDate } from "@/lib/date-utils";
import { roundCurrency } from "@/lib/utils";
import {
  appendSheetRow,
  appendSheetRows,
  readSheetRows,
  updateSheetRow,
  withWriteLock,
} from "@/lib/google-sheets/client";
import { recordAuditLog } from "@/lib/google-sheets/audit";
import type {
  Party,
  PartyEntryType,
  PartyInput,
  PartyLedgerEntry,
  PartyLedgerInput,
  PartyType,
  PartyWithBalance,
} from "@/types/party";

export class DuplicatePartyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DuplicatePartyError";
  }
}

function normalizePhoneDigits(phone: string): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function parseBool(val: string | undefined): boolean {
  if (!val) return false;
  const v = val.trim().toLowerCase();
  return v === "true" || v === "1" || v === "yes";
}

function getTabForPartyType(type: PartyType) {
  return type === "customer" ? SHEET_TABS.CUSTOMERS : SHEET_TABS.BUYERS;
}

function getAuditModuleForPartyType(type: PartyType) {
  return type === "customer" ? "Customers" : "Buyers";
}

function rowToParty(row: string[], partyType: PartyType): Party {
  return {
    party_id: row[0] ?? "",
    party_type: partyType,
    name: row[1] ?? "",
    phone: row[2] ?? "",
    address: row[3] ?? "",
    opening_balance: Number(row[4] ?? 0) || 0,
    notes: row[5] ?? "",
    created_at: row[6] ?? "",
    updated_at: row[7] ?? "",
    is_deleted: parseBool(row[8]),
    shop: (row[9] ?? "").trim() || "Shop 1",
  };
}

function partyToRow(p: Party): (string | number | boolean)[] {
  return [
    p.party_id,
    p.name,
    p.phone,
    p.address,
    p.opening_balance,
    p.notes,
    p.created_at,
    p.updated_at,
    p.is_deleted,
    p.shop,
  ];
}

function rowToLedger(row: string[]): PartyLedgerEntry {
  const partyType: PartyType = row[1] === "buyer" ? "buyer" : "customer";
  const entryType: PartyEntryType = row[4] === "payment" ? "payment" : "bill";
  return {
    ledger_id: row[0] ?? "",
    party_type: partyType,
    party_id: row[2] ?? "",
    date: normalizeSheetDate(row[3] ?? ""),
    entry_type: entryType,
    description: row[5] ?? "",
    amount: Number(row[6] ?? 0) || 0,
    payment_method: row[7] ?? "",
    notes: row[8] ?? "",
    created_at: row[9] ?? "",
    updated_at: row[10] ?? "",
    is_deleted: parseBool(row[11]),
    paid_amount: Number(row[12] ?? 0) || 0,
    shop: (row[13] ?? "").trim() || "Shop 1",
  };
}

function ledgerToRow(e: PartyLedgerEntry): (string | number | boolean)[] {
  return [
    e.ledger_id,
    e.party_type,
    e.party_id,
    e.date,
    e.entry_type,
    e.description,
    e.amount,
    e.payment_method,
    e.notes,
    e.created_at,
    e.updated_at,
    e.is_deleted,
    e.paid_amount ?? 0,
    e.shop,
  ];
}

export async function listParties(partyType: PartyType): Promise<Party[]> {
  const tab = getTabForPartyType(partyType);
  const rows = await readSheetRows(tab);
  return rows
    .filter((r) => r[0])
    .map((r) => rowToParty(r, partyType))
    .filter((p) => !p.is_deleted)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function listPartyLedger(options?: {
  partyType?: PartyType;
  partyId?: string;
}): Promise<PartyLedgerEntry[]> {
  const rows = await readSheetRows(SHEET_TABS.PARTY_LEDGER);
  let items = rows
    .filter((r) => r[0])
    .map(rowToLedger)
    .filter((item) => !item.is_deleted);

  if (options?.partyType) {
    items = items.filter((item) => item.party_type === options.partyType);
  }
  if (options?.partyId) {
    items = items.filter((item) => item.party_id === options.partyId);
  }

  return items.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.created_at.localeCompare(a.created_at);
  });
}

export async function getPartyBalance(
  partyType: PartyType,
  partyId: string
): Promise<number> {
  const list = await listPartiesWithBalances(partyType);
  const found = list.find((p) => p.party_id === partyId);
  return found ? found.balance : 0;
}

export async function listPartiesWithBalances(
  partyType: PartyType
): Promise<PartyWithBalance[]> {
  const [parties, ledger] = await Promise.all([
    listParties(partyType),
    listPartyLedger({ partyType }),
  ]);

  const totalsMap = new Map<
    string,
    { billed: number; paid: number; count: number }
  >();

  for (const entry of ledger) {
    const prev = totalsMap.get(entry.party_id) ?? {
      billed: 0,
      paid: 0,
      count: 0,
    };
    if (entry.entry_type === "bill") {
      prev.billed = roundCurrency(prev.billed + entry.amount);
      if (entry.paid_amount && entry.paid_amount > 0) {
        prev.paid = roundCurrency(prev.paid + entry.paid_amount);
      }
    } else {
      prev.paid = roundCurrency(prev.paid + entry.amount);
    }
    prev.count += 1;
    totalsMap.set(entry.party_id, prev);
  }

  return parties.map((p) => {
    const t = totalsMap.get(p.party_id) ?? { billed: 0, paid: 0, count: 0 };
    const balance = roundCurrency(p.opening_balance + t.billed - t.paid);
    return {
      ...p,
      total_billed: t.billed,
      total_paid: t.paid,
      balance,
      entry_count: t.count,
    };
  });
}

export async function createParty(input: PartyInput): Promise<Party> {
  return withWriteLock(async () => {
    const tab = getTabForPartyType(input.party_type);
    const trimmedPhone = (input.phone ?? "").trim();
    const targetDigits = normalizePhoneDigits(trimmedPhone);
    if (targetDigits) {
      const existingRows = await readSheetRows(tab);
      const duplicate = existingRows
        .filter((r) => r[0])
        .map((r) => rowToParty(r, input.party_type))
        .find(
          (p) =>
            !p.is_deleted &&
            normalizePhoneDigits(p.phone) === targetDigits
        );
      if (duplicate) {
        const label = input.party_type === "customer" ? "customer" : "buyer";
        throw new DuplicatePartyError(
          `A ${label} with this mobile number already exists (${duplicate.name}).`
        );
      }
    }

    const now = getNowISO();
    const record: Party = {
      party_id: crypto.randomUUID(),
      party_type: input.party_type,
      name: input.name.trim(),
      phone: trimmedPhone,
      address: (input.address ?? "").trim(),
      opening_balance: roundCurrency(input.opening_balance ?? 0),
      notes: (input.notes ?? "").trim(),
      shop: (input.shop ?? "").trim() || "Shop 1",
      created_at: now,
      updated_at: now,
      is_deleted: false,
    };

    await appendSheetRow(tab, partyToRow(record));
    await recordAuditLog({
      action: "CREATE",
      module: getAuditModuleForPartyType(input.party_type),
      recordId: record.party_id,
      newValues: record,
    });

    return record;
  });
}

export async function ensurePartyIdForTrade(options: {
  party_type: PartyType;
  party_id?: string;
  party_name?: string;
  shop: string;
}): Promise<string | undefined> {
  if (options.party_id?.trim()) return options.party_id.trim();
  const cleanName = (options.party_name ?? "").trim();
  if (!cleanName) return undefined;

  const targetShop = (options.shop || "Shop 1").trim() || "Shop 1";
  const existing = await listParties(options.party_type);
  const match = existing.find(
    (p) =>
      p.name.trim().toLowerCase() === cleanName.toLowerCase() &&
      (p.shop || "Shop 1") === targetShop
  );
  if (match) return match.party_id;

  const created = await createParty({
    party_type: options.party_type,
    name: cleanName,
    shop: targetShop,
    opening_balance: 0,
  });
  return created.party_id;
}

export async function updateParty(
  partyId: string,
  input: PartyInput
): Promise<Party | null> {
  return withWriteLock(async () => {
    const tab = getTabForPartyType(input.party_type);
    const rows = await readSheetRows(tab);
    const index = rows.findIndex((r) => r[0] === partyId);
    if (index === -1) return null;

    const existing = rowToParty(rows[index], input.party_type);
    if (existing.is_deleted) return null;

    const trimmedPhone = (input.phone ?? "").trim();
    const targetDigits = normalizePhoneDigits(trimmedPhone);
    if (targetDigits) {
      const duplicate = rows
        .filter((r) => r[0])
        .map((r) => rowToParty(r, input.party_type))
        .find(
          (p) =>
            !p.is_deleted &&
            p.party_id !== partyId &&
            normalizePhoneDigits(p.phone) === targetDigits
        );
      if (duplicate) {
        const label = input.party_type === "customer" ? "customer" : "buyer";
        throw new DuplicatePartyError(
          `A ${label} with this mobile number already exists (${duplicate.name}).`
        );
      }
    }

    const updated: Party = {
      ...existing,
      name: input.name.trim(),
      phone: trimmedPhone,
      address: (input.address ?? "").trim(),
      opening_balance: roundCurrency(input.opening_balance ?? 0),
      notes: (input.notes ?? "").trim(),
      shop: input.shop !== undefined ? input.shop.trim() || "Shop 1" : existing.shop,
      updated_at: getNowISO(),
    };

    await updateSheetRow(tab, index + 2, partyToRow(updated));
    await recordAuditLog({
      action: "UPDATE",
      module: getAuditModuleForPartyType(input.party_type),
      recordId: partyId,
      oldValues: existing,
      newValues: updated,
    });

    return updated;
  });
}

export async function softDeleteParty(
  partyId: string,
  partyType: PartyType
): Promise<boolean> {
  return withWriteLock(async () => {
    const tab = getTabForPartyType(partyType);
    const rows = await readSheetRows(tab);
    const index = rows.findIndex((r) => r[0] === partyId);
    if (index === -1) return false;

    const existing = rowToParty(rows[index], partyType);
    if (existing.is_deleted) return false;

    const deleted: Party = {
      ...existing,
      updated_at: getNowISO(),
      is_deleted: true,
    };

    await updateSheetRow(tab, index + 2, partyToRow(deleted));
    await recordAuditLog({
      action: "DELETE",
      module: getAuditModuleForPartyType(partyType),
      recordId: partyId,
      oldValues: existing,
      newValues: deleted,
    });

    return true;
  });
}

export async function createPartyLedgerEntriesBatch(
  inputs: PartyLedgerInput[]
): Promise<PartyLedgerEntry[]> {
  if (inputs.length === 0) return [];
  return withWriteLock(async () => {
    const now = getNowISO();
    const records: PartyLedgerEntry[] = inputs.map((input) => ({
      ledger_id: crypto.randomUUID(),
      party_type: input.party_type,
      party_id: input.party_id,
      date: input.date,
      entry_type: input.entry_type,
      description: (input.description ?? "").trim(),
      amount: roundCurrency(input.amount),
      paid_amount: roundCurrency(input.paid_amount ?? 0),
      payment_method: (input.payment_method ?? "").trim(),
      notes: (input.notes ?? "").trim(),
      shop: (input.shop ?? "").trim() || "Shop 1",
      created_at: now,
      updated_at: now,
      is_deleted: false,
    }));

    await appendSheetRows(
      SHEET_TABS.PARTY_LEDGER,
      records.map(ledgerToRow)
    );
    for (const record of records) {
      await recordAuditLog({
        action: "CREATE",
        module: "Party_Ledger",
        recordId: record.ledger_id,
        newValues: record,
      });
    }
    return records;
  });
}

export async function createPartyLedgerEntry(
  input: PartyLedgerInput
): Promise<PartyLedgerEntry> {
  const [created] = await createPartyLedgerEntriesBatch([input]);
  return created;
}

export async function updatePartyLedgerEntry(
  ledgerId: string,
  input: PartyLedgerInput
): Promise<PartyLedgerEntry | null> {
  return withWriteLock(async () => {
    const rows = await readSheetRows(SHEET_TABS.PARTY_LEDGER);
    const index = rows.findIndex((r) => r[0] === ledgerId);
    if (index === -1) return null;

    const existing = rowToLedger(rows[index]);
    if (existing.is_deleted) return null;

    const updated: PartyLedgerEntry = {
      ...existing,
      date: input.date,
      entry_type: input.entry_type,
      description: (input.description ?? "").trim(),
      amount: roundCurrency(input.amount),
      paid_amount: roundCurrency(input.paid_amount ?? existing.paid_amount ?? 0),
      payment_method: (input.payment_method ?? "").trim(),
      notes: (input.notes ?? "").trim(),
      shop: input.shop !== undefined ? input.shop.trim() || "Shop 1" : existing.shop,
      updated_at: getNowISO(),
    };

    await updateSheetRow(
      SHEET_TABS.PARTY_LEDGER,
      index + 2,
      ledgerToRow(updated)
    );
    await recordAuditLog({
      action: "UPDATE",
      module: "Party_Ledger",
      recordId: ledgerId,
      oldValues: existing,
      newValues: updated,
    });

    return updated;
  });
}

export async function softDeletePartyLedgerEntry(
  ledgerId: string
): Promise<boolean> {
  return withWriteLock(async () => {
    const rows = await readSheetRows(SHEET_TABS.PARTY_LEDGER);
    const index = rows.findIndex((r) => r[0] === ledgerId);
    if (index === -1) return false;

    const existing = rowToLedger(rows[index]);
    if (existing.is_deleted) return false;

    const deleted: PartyLedgerEntry = {
      ...existing,
      updated_at: getNowISO(),
      is_deleted: true,
    };

    await updateSheetRow(
      SHEET_TABS.PARTY_LEDGER,
      index + 2,
      ledgerToRow(deleted)
    );
    await recordAuditLog({
      action: "DELETE",
      module: "Party_Ledger",
      recordId: ledgerId,
      oldValues: existing,
      newValues: deleted,
    });

    return true;
  });
}
