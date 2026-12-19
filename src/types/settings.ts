export interface AppSettings {
  business_name: string;
  logo_url: string;
  currency: string;
  currency_symbol: string;
  timezone: string;
  expense_categories: string[];
  application_version: string;
}

export type AuditAction = "CREATE" | "UPDATE" | "DELETE";
export type AuditModule = "Purchases" | "Sales" | "Expenses" | "Settings";

export interface AuditLogEntry {
  log_id: string;
  action: AuditAction;
  module: AuditModule;
  record_id: string;
  old_values: string;
  new_values: string;
  timestamp: string;
}
