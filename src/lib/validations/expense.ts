import { z } from "zod";
import { getTodayIST } from "@/lib/date-utils";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const expenseSchema = z.object({
  date: z
    .string()
    .optional()
    .transform((val) => (val && val.trim() ? val.trim() : getTodayIST()))
    .pipe(z.string().regex(isoDateRegex, "Date must be in YYYY-MM-DD format")),
  category: z
    .string()
    .trim()
    .max(60, "Category must be 60 characters or fewer")
    .optional()
    .default(""),
  description: z
    .string()
    .trim()
    .max(200, "Description must be 200 characters or fewer")
    .optional()
    .default(""),
  amount: z.preprocess(
    (val) => (val === "" || val === null || val === undefined || Number.isNaN(val) ? 0 : val),
    z.coerce
      .number({ error: "Amount must be a valid number" })
      .finite("Amount must be finite")
      .min(0, "Amount cannot be negative")
      .max(100_000_000, "Amount is too large")
  ),
  payment_method: z
    .string()
    .trim()
    .max(50, "Payment method must be 50 characters or fewer")
    .optional()
    .default(""),
  notes: z
    .string()
    .trim()
    .max(500, "Notes must be 500 characters or fewer")
    .optional()
    .default(""),
  shop: z.string().trim().max(60).optional().default("Shop 1"),
});

export type ExpenseSchemaInput = z.infer<typeof expenseSchema>;
