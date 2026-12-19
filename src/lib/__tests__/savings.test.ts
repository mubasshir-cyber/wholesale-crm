import { describe, it, expect, vi, beforeEach } from "vitest";
import { resetSheetsClientCache } from "@/lib/google-sheets/client";
import { savingSchema } from "@/lib/validations/saving";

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
              requestBody.values.forEach(
                (row: (string | number | boolean)[], idx: number) => {
                  mockSheetsStore[tab][startRow + idx] = row;
                }
              );
              return { data: {} };
            }),
          },
        },
      })),
    },
  };
});

import {
  createSaving,
  listSavings,
  softDeleteSaving,
} from "@/lib/google-sheets/savings";

describe("Bank Savings Module", () => {
  beforeEach(() => {
    for (const k of Object.keys(mockSheetsStore)) {
      delete mockSheetsStore[k];
    }
    resetSheetsClientCache();
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "test@project.iam.gserviceaccount.com";
    process.env.GOOGLE_PRIVATE_KEY = "-----BEGIN PRIVATE KEY-----\\nKEY\\n-----END PRIVATE KEY-----\\n";
    process.env.GOOGLE_SHEETS_SPREADSHEET_ID = "mock-spreadsheet-id";
  });

  it("validates savingSchema and performs CRUD + soft delete", async () => {
    const parsed = savingSchema.parse({
      date: "2026-12-20",
      entry_type: "deposit",
      account_name: "HDFC Bank",
      amount: 10000,
    });
    expect(parsed.amount).toBe(10000);

    const created = await createSaving(parsed);
    expect(created.saving_id).toMatch(/^[0-9a-f-]{36}$/);

    const list = await listSavings();
    expect(list).toHaveLength(1);
    expect(list[0].account_name).toBe("HDFC Bank");

    const deleted = await softDeleteSaving(created.saving_id);
    expect(deleted).toBe(true);
    expect(await listSavings()).toHaveLength(0);
  });
});
