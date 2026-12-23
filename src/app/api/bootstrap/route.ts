import { NextRequest } from "next/server";
import { apiOk, handleApiError, requireAdminApi } from "@/lib/auth/api-response";
import { proxyToBackend } from "@/lib/backend-proxy";
import { preloadTabs } from "@/lib/google-sheets/client";
import { listPurchases } from "@/lib/google-sheets/purchases";
import { listSales } from "@/lib/google-sheets/sales";
import { listExpenses } from "@/lib/google-sheets/expenses";
import { listSavings } from "@/lib/google-sheets/savings";
import { listPartiesWithBalances } from "@/lib/google-sheets/parties";
import { getSettings } from "@/lib/google-sheets/settings";
import { SHEET_TABS } from "@/config/constants";

export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  const proxied = await proxyToBackend(req);
  if (proxied) return proxied;

  try {
    // Warm all primary tabs in a single Google Sheets batchGet call
    await preloadTabs([
      SHEET_TABS.PURCHASES,
      SHEET_TABS.SALES,
      SHEET_TABS.EXPENSES,
      SHEET_TABS.SAVINGS,
      SHEET_TABS.CUSTOMERS,
      SHEET_TABS.BUYERS,
      SHEET_TABS.PARTY_LEDGER,
      SHEET_TABS.SETTINGS,
    ]);

    const [
      purchases,
      sales,
      expenses,
      savings,
      customers,
      buyers,
      settings,
    ] = await Promise.all([
      listPurchases(),
      listSales(),
      listExpenses(),
      listSavings(),
      listPartiesWithBalances("customer"),
      listPartiesWithBalances("buyer"),
      getSettings(),
    ]);

    const productMap = new Map<string, string>();
    for (const p of purchases) {
      const name = p.product_name.trim();
      if (name && !productMap.has(name.toLowerCase())) {
        productMap.set(name.toLowerCase(), name);
      }
    }
    for (const s of sales) {
      const name = s.product_name.trim();
      if (name && !productMap.has(name.toLowerCase())) {
        productMap.set(name.toLowerCase(), name);
      }
    }
    const products = Array.from(productMap.values()).sort((a, b) =>
      a.localeCompare(b)
    );

    return apiOk({
      purchases,
      sales,
      expenses,
      savings,
      customers,
      buyers,
      products,
      settings,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
