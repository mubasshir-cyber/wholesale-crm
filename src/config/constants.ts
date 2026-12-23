export const APP_NAME = "Wholesale CRM";
export const APP_VERSION = "1.0.0";
export const DEFAULT_CURRENCY = "INR";
export const DEFAULT_CURRENCY_SYMBOL = "₹";
export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export const DEFAULT_EXPENSE_CATEGORIES = [
  "Transport",
  "Labour",
  "Rent",
  "Electricity",
  "Packaging",
  "Food",
  "Miscellaneous",
] as const;

export const SHEET_TABS = {
  PURCHASES: "Purchases",
  SALES: "Sales",
  EXPENSES: "Expenses",
  CUSTOMERS: "Customers",
  BUYERS: "Buyers",
  PARTY_LEDGER: "Party_Ledger",
  SAVINGS: "Savings",
  SETTINGS: "Settings",
  AUDIT_LOG: "Audit_Log",
} as const;

export const SHEET_HEADERS = {
  Purchases: [
    "purchase_id",
    "date",
    "product_name",
    "purchase_rate",
    "pcs",
    "total_amount",
    "notes",
    "created_at",
    "updated_at",
    "is_deleted",
    "buyer_name",
    "paid_amount",
    "balance_amount",
    "shop",
  ],
  Sales: [
    "sale_id",
    "date",
    "product_name",
    "sale_rate",
    "pcs",
    "total_amount",
    "notes",
    "created_at",
    "updated_at",
    "is_deleted",
    "customer_name",
    "paid_amount",
    "balance_amount",
    "shop",
  ],
  Expenses: [
    "expense_id",
    "date",
    "category",
    "description",
    "amount",
    "payment_method",
    "notes",
    "created_at",
    "updated_at",
    "is_deleted",
    "shop",
  ],
  Customers: [
    "customer_id",
    "name",
    "phone",
    "address",
    "opening_balance",
    "notes",
    "created_at",
    "updated_at",
    "is_deleted",
    "shop",
  ],
  Buyers: [
    "buyer_id",
    "name",
    "phone",
    "address",
    "opening_balance",
    "notes",
    "created_at",
    "updated_at",
    "is_deleted",
    "shop",
  ],
  Party_Ledger: [
    "ledger_id",
    "party_type",
    "party_id",
    "date",
    "entry_type",
    "description",
    "amount",
    "payment_method",
    "notes",
    "created_at",
    "updated_at",
    "is_deleted",
    "paid_amount",
    "shop",
  ],
  Savings: [
    "saving_id",
    "date",
    "entry_type",
    "account_name",
    "amount",
    "notes",
    "created_at",
    "updated_at",
    "is_deleted",
    "shop",
  ],
  Settings: ["key", "value"],
  Audit_Log: [
    "log_id",
    "action",
    "module",
    "record_id",
    "old_values",
    "new_values",
    "timestamp",
  ],
} as const;

export const DEFAULT_SHOPS = ["Shop 1", "Shop 2"] as const;

export const DEFAULT_SETTINGS = {
  business_name: "ZR Collection",
  logo_url: "/logo.svg",
  address: "",
  phones: [] as string[],
  currency: DEFAULT_CURRENCY,
  currency_symbol: DEFAULT_CURRENCY_SYMBOL,
  timezone: DEFAULT_TIMEZONE,
  expense_categories: [...DEFAULT_EXPENSE_CATEGORIES],
  shops: [...DEFAULT_SHOPS],
  application_version: APP_VERSION,
};

export const PAYMENT_METHODS = [
  "Cash",
  "UPI",
  "Bank Transfer",
  "Cheque",
  "Card",
  "Other",
] as const;

export const SESSION_COOKIE_NAME = "wcrm_session";
