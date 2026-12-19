export type PartyType = "customer" | "buyer";
export type PartyEntryType = "bill" | "payment";

export interface Party {
  party_id: string;
  party_type: PartyType;
  name: string;
  phone: string;
  address: string;
  opening_balance: number;
  notes: string;
  shop: string;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
}

export interface PartyWithBalance extends Party {
  total_billed: number;
  total_paid: number;
  balance: number; // opening_balance + total_billed - total_paid
  entry_count: number;
}

export interface PartyInput {
  party_type: PartyType;
  name: string;
  phone?: string;
  address?: string;
  opening_balance?: number;
  notes?: string;
  shop?: string;
}

export interface PartyLedgerEntry {
  ledger_id: string;
  party_type: PartyType;
  party_id: string;
  date: string; // YYYY-MM-DD
  entry_type: PartyEntryType;
  description: string;
  amount: number;
  paid_amount?: number;
  payment_method: string;
  notes: string;
  shop: string;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
}

export interface PartyLedgerInput {
  party_type: PartyType;
  party_id: string;
  date: string;
  entry_type: PartyEntryType;
  description?: string;
  amount: number;
  paid_amount?: number;
  payment_method?: string;
  notes?: string;
  shop?: string;
}
