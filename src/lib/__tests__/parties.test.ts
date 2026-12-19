import { describe, it, expect, vi, beforeEach } from "vitest";
import { resetSheetsClientCache } from "@/lib/google-sheets/client";
import { partyLedgerSchema, partySchema } from "@/lib/validations/party";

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
  DuplicatePartyError,
  createParty,
  createPartyLedgerEntry,
  listPartiesWithBalances,
  softDeleteParty,
} from "@/lib/google-sheets/parties";

describe("Customers & Buyers Party Ledger", () => {
  beforeEach(() => {
    for (const k of Object.keys(mockSheetsStore)) {
      delete mockSheetsStore[k];
    }
    resetSheetsClientCache();
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "test@project.iam.gserviceaccount.com";
    process.env.GOOGLE_PRIVATE_KEY = "-----BEGIN PRIVATE KEY-----\\nKEY\\n-----END PRIVATE KEY-----\\n";
    process.env.GOOGLE_SHEETS_SPREADSHEET_ID = "mock-spreadsheet-id";
  });

  it("validates party and ledger schemas including 10-digit phone", () => {
    const c = partySchema.parse({
      party_type: "customer",
      name: "Fashion Point",
      phone: "+91 9876543210",
      opening_balance: 500,
    });
    expect(c.opening_balance).toBe(500);
    expect(c.phone).toBe("+91 9876543210");

    expect(() =>
      partySchema.parse({
        party_type: "customer",
        name: "Bad Phone",
        phone: "99887766554444",
      })
    ).toThrow();

    const entry = partyLedgerSchema.parse({
      party_type: "customer",
      party_id: "cust-1",
      date: "2026-12-20",
      entry_type: "payment",
      amount: 1200,
    });
    expect(entry.amount).toBe(1200);
  });

  it("tracks opening balance, bills, payments, and net balance", async () => {
    const customer = await createParty({
      party_type: "customer",
      name: "Star Garments",
      phone: "9999999999",
      opening_balance: 1000,
    });

    await createPartyLedgerEntry({
      party_type: "customer",
      party_id: customer.party_id,
      date: "2026-12-20",
      entry_type: "bill",
      description: "Invoice #1",
      amount: 5000,
      paid_amount: 2500,
      payment_method: "UPI",
    });

    const list = await listPartiesWithBalances("customer");
    expect(list).toHaveLength(1);
    expect(list[0].total_billed).toBe(5000);
    expect(list[0].total_paid).toBe(2500);
    expect(list[0].balance).toBe(3500); // 1000 + 5000 - 2500

    await expect(
      createParty({
        party_type: "customer",
        name: "Duplicate Phone",
        phone: "+91 9999999999",
      })
    ).rejects.toThrow(DuplicatePartyError);

    const deleted = await softDeleteParty(customer.party_id, "customer");
    expect(deleted).toBe(true);
    expect(await listPartiesWithBalances("customer")).toHaveLength(0);
  });
});
