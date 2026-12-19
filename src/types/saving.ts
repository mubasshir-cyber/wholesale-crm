export type SavingEntryType = "deposit" | "withdrawal";

export interface Saving {
  saving_id: string;
  date: string; // YYYY-MM-DD
  entry_type: SavingEntryType;
  account_name: string;
  amount: number;
  notes: string;
  shop: string;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
}

export interface SavingInput {
  date: string;
  entry_type: SavingEntryType;
  account_name?: string;
  amount: number;
  notes?: string;
  shop?: string;
}
