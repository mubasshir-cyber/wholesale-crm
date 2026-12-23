import { z } from "zod";

export const settingsSchema = z.object({
  business_name: z
    .string()
    .trim()
    .min(1, "Business name is required")
    .max(100, "Business name must be 100 characters or fewer"),
  logo_url: z
    .string()
    .trim()
    .max(45000, "Logo image is too large. Please upload a smaller image.")
    .optional()
    .default("/logo.svg"),
  address: z.string().trim().max(300, "Address is too long").optional().default(""),
  phones: z
    .array(z.string().trim().min(1).max(25))
    .max(10, "Maximum 10 mobile numbers allowed")
    .optional()
    .default([]),
  expense_categories: z
    .array(
      z
        .string()
        .trim()
        .min(1, "Category cannot be empty")
        .max(60, "Category name is too long")
    )
    .min(1, "At least one expense category is required")
    .max(30, "Maximum 30 expense categories allowed"),
  shops: z
    .array(
      z
        .string()
        .trim()
        .min(1, "Shop name cannot be empty")
        .max(60, "Shop name is too long")
    )
    .min(1, "At least one shop is required")
    .max(10, "Maximum 10 shops allowed")
    .optional(),
  shop_profiles: z
    .record(
      z.string(),
      z.object({
        business_name: z.string().trim().max(100).optional(),
        logo_url: z.string().trim().max(45000).optional(),
        address: z.string().trim().max(300).optional(),
        phones: z.array(z.string().trim().min(1).max(25)).max(10).optional(),
        expense_categories: z
          .array(z.string().trim().min(1).max(60))
          .max(30)
          .optional(),
      })
    )
    .optional(),
});

export type SettingsSchemaInput = z.infer<typeof settingsSchema>;
