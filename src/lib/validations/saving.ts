import { z } from "zod";
import { getTodayIST } from "@/lib/date-utils";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const savingSchema = z.object({
  date: z
    .string()
    .optional()
    .transform((val) => (val && val.trim() ? val.trim() : getTodayIST()))
    .pipe(z.string().regex(isoDateRegex, "Date must be in YYYY-MM-DD format")),
  entry_type: z.enum(["deposit", "withdrawal"]).default("deposit"),
  account_name: z
    .string()
    .trim()
    .max(100, "Account name must be 100 characters or fewer")
    .optional()
    .default(""),
  amount: z.preprocess(
    (val) =>
      val === "" || val === null || val === undefined || Number.isNaN(val)
        ? 0
        : val,
    z.coerce
      .number({ error: "Amount must be a valid number" })
      .finite("Amount must be finite")
      .positive("Amount must be greater than 0")
      .max(100_000_000, "Amount is too large")
  ),
  notes: z
    .string()
    .trim()
    .max(500, "Notes must be 500 characters or fewer")
    .optional()
    .default(""),
  shop: z.string().trim().max(60).optional().default("Shop 1"),
});

export type SavingSchemaInput = z.infer<typeof savingSchema>;
