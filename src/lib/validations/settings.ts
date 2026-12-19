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
});

export type SettingsSchemaInput = z.infer<typeof settingsSchema>;
