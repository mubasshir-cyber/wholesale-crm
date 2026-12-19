import { z } from "zod";
import { getTodayIST } from "@/lib/date-utils";
import { normalizeProductName } from "@/lib/utils";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalNonNegativeNumber = (errorMsg: string) =>
  z.preprocess(
    (val) => (val === "" || val === null || val === undefined || Number.isNaN(val) ? 0 : val),
    z.coerce
      .number({ error: errorMsg })
      .finite("Value must be finite")
      .min(0, "Value cannot be negative")
      .max(100_000_000, "Value is too large")
  );

const optionalNonNegativeInt = (errorMsg: string) =>
  z.preprocess(
    (val) => (val === "" || val === null || val === undefined || Number.isNaN(val) ? 0 : val),
    z.coerce
      .number({ error: errorMsg })
      .int("Quantity (PCS) must be a whole number")
      .min(0, "Quantity (PCS) cannot be negative")
      .max(10_000_000, "Quantity is too large")
  );

export const purchaseSchema = z.object({
  date: z
    .string()
    .optional()
    .transform((val) => (val && val.trim() ? val.trim() : getTodayIST()))
    .pipe(z.string().regex(isoDateRegex, "Date must be in YYYY-MM-DD format")),
  product_name: z
    .string()
    .optional()
    .default("")
    .transform((val) => normalizeProductName(val))
    .pipe(
      z.string().max(120, "Product name must be 120 characters or fewer")
    ),
  purchase_rate: optionalNonNegativeNumber("Purchase rate must be a valid number"),
  pcs: optionalNonNegativeInt("Quantity (PCS) must be a valid number"),
  notes: z
    .string()
    .max(500, "Notes must be 500 characters or fewer")
    .optional()
    .default(""),
  buyer_id: z.string().trim().optional().default(""),
  buyer_name: z.string().trim().max(120).optional().default(""),
  paid_amount: z.preprocess(
    (val) => (val === "" || val === null || val === undefined || Number.isNaN(val) ? 0 : val),
    z.coerce
      .number({ error: "Paid amount must be a valid number" })
      .finite("Paid amount must be finite")
      .min(0, "Paid amount cannot be negative")
      .max(100_000_000, "Paid amount is too large")
  ),
  payment_method: z.string().trim().max(50).optional().default("Cash"),
  shop: z.string().trim().max(60).optional().default("Shop 1"),
});

export type PurchaseSchemaInput = z.infer<typeof purchaseSchema>;
