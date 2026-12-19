import { describe, it, expect, vi, beforeEach } from "vitest";
import { resetSheetsClientCache } from "@/lib/google-sheets/client";

// In-memory mock of Google Spreadsheet tabs
const mockSheetsStore: Record<string, (string | number | boolean)[][]> = {};

vi.mock("googleapis", () => {
  return {
    google: {
      auth: {
        JWT: vi.fn().mockImplementation(() => ({})),
      },
      sheets: vi.fn().mockImplementation(() => ({
        spreadsheets: {
          get: vi.fn().mockImplementation(async () => ({
            data: {
              sheets: Object.keys(mockSheetsStore).map((title) => ({
                properties: { title },
              })),
            },
          })),
          batchUpdate: vi.fn().mockImplementation(async ({ requestBody }) => {
            for (const req of requestBody.requests ?? []) {
              const title = req.addSheet?.properties?.title;
              if (title && !mockSheetsStore[title]) {
                mockSheetsStore[title] = [];
              }
            }
            return { data: {} };
          }),
          values: {
            batchGet: vi.fn().mockImplementation(async ({ ranges }) => ({
              data: {
                valueRanges: (ranges as string[]).map((r) => {
                  const tab = r.split("!")[0];
                  return {
                    values: mockSheetsStore[tab]?.[0]
                      ? [mockSheetsStore[tab][0]]
                      : [],
                  };
                }),
              },
            })),
            batchUpdate: vi.fn().mockImplementation(async ({ requestBody }) => {
              for (const d of requestBody.data ?? []) {
                const tab = String(d.range).split("!")[0];
                mockSheetsStore[tab] = mockSheetsStore[tab] ?? [];
                mockSheetsStore[tab][0] = d.values[0];
              }
              return { data: {} };
            }),
            get: vi.fn().mockImplementation(async ({ range }) => {
              const tab = String(range).split("!")[0];
              const rows = (mockSheetsStore[tab] ?? []).slice(1);
              return { data: { values: rows } };
            }),
            append: vi.fn().mockImplementation(async ({ range, requestBody }) => {
              const tab = String(range).split("!")[0];
              mockSheetsStore[tab] = mockSheetsStore[tab] ?? [];
              mockSheetsStore[tab].push(...requestBody.values);
              return { data: {} };
            }),
            update: vi.fn().mockImplementation(async ({ range, requestBody }) => {
              const [tab, cell] = String(range).split("!");
              const match = cell.match(/\d+/);
              const startRow = match ? Number(match[0]) - 1 : 1;
              mockSheetsStore[tab] = mockSheetsStore[tab] ?? [];
              requestBody.values.forEach((row: (string | number | boolean)[], idx: number) => {
                mockSheetsStore[tab][startRow + idx] = row;
              });
              return { data: {} };
            }),
          },
        },
      })),
    },
  };
});

import {
  createPurchase,
  listPurchases,
  softDeletePurchase,
  updatePurchase,
} from "@/lib/google-sheets/purchases";
import {
  BalanceExceededError,
  createSale,
  listSales,
} from "@/lib/google-sheets/sales";
import { createExpense, listExpenses } from "@/lib/google-sheets/expenses";
import { getProductSuggestions } from "@/lib/google-sheets/products";
import { getSettings, updateSettings } from "@/lib/google-sheets/settings";

describe("Google Sheets CRUD Integration (Mocked API)", () => {
  beforeEach(() => {
    for (const k of Object.keys(mockSheetsStore)) {
      delete mockSheetsStore[k];
    }
    resetSheetsClientCache();
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "test@project.iam.gserviceaccount.com";
    process.env.GOOGLE_PRIVATE_KEY = "-----BEGIN PRIVATE KEY-----\\nKEY\\n-----END PRIVATE KEY-----\\n";
    process.env.GOOGLE_SHEETS_SPREADSHEET_ID = "mock-spreadsheet-id";
  });

  it("initializes tabs, performs Purchase CRUD, soft deletes, and logs audit events", async () => {
    const created = await createPurchase({
      date: "2026-12-19",
      product_name: "  Cotton   Shirt ",
      purchase_rate: 200,
      pcs: 100,
      notes: "Batch A",
    });

    expect(created.purchase_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(created.product_name).toBe("Cotton Shirt");
    expect(created.total_amount).toBe(20000);

    let list = await listPurchases();
    expect(list).toHaveLength(1);

    const updated = await updatePurchase(created.purchase_id, {
      date: "2026-12-19",
      product_name: "Cotton Shirt",
      purchase_rate: 220,
      pcs: 50,
      notes: "Updated",
    });
    expect(updated?.total_amount).toBe(11000);

    const deleted = await softDeletePurchase(created.purchase_id);
    expect(deleted).toBe(true);

    list = await listPurchases();
    expect(list).toHaveLength(0);

    // Audit_Log should have header + CREATE + UPDATE + DELETE = 4 rows
    expect(mockSheetsStore["Audit_Log"]).toHaveLength(4);
  });

  it("creates sales, expenses, product suggestions, and settings", async () => {
    await createPurchase({
      date: "2026-12-19",
      product_name: "Silk Saree",
      purchase_rate: 800,
      pcs: 20,
    });

    await createSale({
      date: "2026-12-19",
      product_name: "Silk Saree",
      sale_rate: 1200,
      pcs: 10,
    });

    await expect(
      createSale({
        date: "2026-12-19",
        product_name: "Silk Saree",
        sale_rate: 1200,
        pcs: 15,
      })
    ).rejects.toThrow(BalanceExceededError);
    await createExpense({
      date: "2026-12-19",
      category: "Transport",
      description: "Delivery",
      amount: 450,
    });

    expect(await listSales()).toHaveLength(1);
    expect(await listExpenses()).toHaveLength(1);

    const suggestions = await getProductSuggestions();
    expect(suggestions).toContain("Silk Saree");

    const initialSettings = await getSettings();
    expect(initialSettings.currency).toBe("INR");
    expect(initialSettings.timezone).toBe("Asia/Kolkata");

    const updatedSettings = await updateSettings({
      business_name: "Star Traders",
      expense_categories: ["Transport", "Rent"],
    });
    expect(updatedSettings.business_name).toBe("Star Traders");
    expect(updatedSettings.expense_categories).toEqual(["Transport", "Rent"]);
  });
});
