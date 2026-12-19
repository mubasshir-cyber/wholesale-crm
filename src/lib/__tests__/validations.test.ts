import { describe, it, expect } from "vitest";
import { purchaseSchema } from "@/lib/validations/purchase";
import { saleSchema } from "@/lib/validations/sale";
import { expenseSchema } from "@/lib/validations/expense";
import { settingsSchema } from "@/lib/validations/settings";

describe("Zod Validations", () => {
  it("normalizes whitespace in product_name and allows empty/optional fields", () => {
    const p = purchaseSchema.parse({
      date: "2026-12-19",
      product_name: "  Cotton   Shirt  ",
      purchase_rate: 200,
      pcs: 100,
    });
    expect(p.product_name).toBe("Cotton Shirt");

    const emptyPurchase = purchaseSchema.parse({});
    expect(emptyPurchase.product_name).toBe("");
    expect(emptyPurchase.purchase_rate).toBe(0);
    expect(emptyPurchase.pcs).toBe(0);
    expect(emptyPurchase.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const s = saleSchema.parse({
      date: "2026-12-19",
      product_name: "",
      sale_rate: 300,
      pcs: 40,
    });
    expect(s.product_name).toBe("");
  });

  it("rejects negative rates, non-integer PCS, and invalid dates", () => {
    expect(() =>
      purchaseSchema.parse({
        date: "19-12-2026",
        product_name: "Shirt",
        purchase_rate: 100,
        pcs: 10,
      })
    ).toThrow();

    expect(() =>
      saleSchema.parse({
        date: "2026-12-19",
        product_name: "Shirt",
        sale_rate: -5,
        pcs: 10,
      })
    ).toThrow();

    expect(() =>
      purchaseSchema.parse({
        date: "2026-12-19",
        product_name: "Shirt",
        purchase_rate: 100,
        pcs: 2.5,
      })
    ).toThrow();
  });

  it("validates expense and settings schemas", () => {
    const exp = expenseSchema.parse({
      date: "2026-12-19",
      category: "Transport",
      description: "Freight",
      amount: "450.5",
    });
    expect(exp.amount).toBe(450.5);

    const emptyExp = expenseSchema.parse({});
    expect(emptyExp.amount).toBe(0);
    expect(emptyExp.description).toBe("");

    const settings = settingsSchema.parse({
      business_name: "Acme Wholesale",
      expense_categories: ["Transport", "Rent"],
    });
    expect(settings.expense_categories).toHaveLength(2);
  });
});
