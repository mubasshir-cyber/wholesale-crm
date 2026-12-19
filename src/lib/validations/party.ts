import { z } from "zod";
import { getTodayIST } from "@/lib/date-utils";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const partySchema = z.object({
  party_type: z.enum(["customer", "buyer"]),
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(120, "Name must be 120 characters or fewer"),
  phone: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine(
      (val) => {
        if (!val) return true;
        // Accepts "+91 9876543210" or "9876543210" (10 digits)
        return /^(\+\d{1,4}\s?)?\d{10}$/.test(val);
      },
      { message: "Mobile number must be exactly 10 digits (with optional country code)" }
    ),
  address: z
    .string()
    .trim()
    .max(250, "Address must be 250 characters or fewer")
    .optional()
    .default(""),
  opening_balance: z.preprocess(
    (val) =>
      val === "" || val === null || val === undefined || Number.isNaN(val)
        ? 0
        : val,
    z.coerce
      .number({ error: "Opening balance must be a valid number" })
      .finite("Opening balance must be finite")
      .min(0, "Opening balance cannot be negative")
      .max(100_000_000, "Opening balance is too large")
  ),
  notes: z
    .string()
    .trim()
    .max(500, "Notes must be 500 characters or fewer")
    .optional()
    .default(""),
  shop: z.string().trim().max(60).optional().default("Shop 1"),
});

export const partyLedgerSchema = z.object({
  party_type: z.enum(["customer", "buyer"]),
  party_id: z.string().trim().min(1, "Party is required"),
  date: z
    .string()
    .optional()
    .transform((val) => (val && val.trim() ? val.trim() : getTodayIST()))
    .pipe(z.string().regex(isoDateRegex, "Date must be in YYYY-MM-DD format")),
  entry_type: z.enum(["bill", "payment"]),
  description: z
    .string()
    .trim()
    .max(200, "Description must be 200 characters or fewer")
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
      .min(0, "Amount cannot be negative")
      .max(100_000_000, "Amount is too large")
  ),
  paid_amount: z.preprocess(
    (val) =>
      val === "" || val === null || val === undefined || Number.isNaN(val)
        ? 0
        : val,
    z.coerce
      .number({ error: "Paid amount must be a valid number" })
      .finite("Paid amount must be finite")
      .min(0, "Paid amount cannot be negative")
      .max(100_000_000, "Paid amount is too large")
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
