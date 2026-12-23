export interface ShopProfile {
  business_name?: string;
  logo_url?: string;
  address?: string;
  phones?: string[];
  expense_categories?: string[];
}

export interface AppSettings {
  business_name: string;
  logo_url: string;
  address?: string;
  phones?: string[];
  currency: string;
  currency_symbol: string;
  timezone: string;
  expense_categories: string[];
  shops: string[];
  shop_profiles?: Record<string, ShopProfile>;
  application_version: string;
}

export type AuditAction = "CREATE" | "UPDATE" | "DELETE";
export type AuditModule =
  | "Purchases"
  | "Sales"
  | "Expenses"
  | "Customers"
  | "Buyers"
  | "Party_Ledger"
  | "Savings"
  | "Settings";

export interface AuditLogEntry {
  log_id: string;
  action: AuditAction;
  module: AuditModule;
  record_id: string;
  old_values: string;
  new_values: string;
  timestamp: string;
}
