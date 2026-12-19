export interface Purchase {
  purchase_id: string;
  date: string; // YYYY-MM-DD
  product_name: string;
  purchase_rate: number;
  pcs: number;
  total_amount: number;
  notes: string;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
}

export interface PurchaseInput {
  date: string;
  product_name: string;
  purchase_rate: number;
  pcs: number;
  notes?: string;
}
