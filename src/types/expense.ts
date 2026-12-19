export interface Expense {
  expense_id: string;
  date: string; // YYYY-MM-DD
  category: string;
  description: string;
  amount: number;
  payment_method: string;
  notes: string;
  shop: string;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
}

export interface ExpenseInput {
  date: string;
  category: string;
  description: string;
  amount: number;
  payment_method?: string;
  notes?: string;
  shop?: string;
}
