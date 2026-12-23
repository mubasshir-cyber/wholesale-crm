import { NextRequest } from "next/server";
import { apiOk, handleApiError, requireAdminApi } from "@/lib/auth/api-response";
import { getBackendApiUrl } from "@/lib/backend-proxy";
import { listPurchases } from "@/lib/google-sheets/purchases";
import { listSales } from "@/lib/google-sheets/sales";
import { listExpenses } from "@/lib/google-sheets/expenses";
import { buildDashboardData } from "@/lib/calculations/analytics";
import type { Purchase } from "@/types/purchase";
import type { Sale } from "@/types/sale";
import type { Expense } from "@/types/expense";

async function fetchBackendJson<T>(baseUrl: string, path: string): Promise<T[]> {
  const headers: Record<string, string> = {};
  const apiKey = process.env.BACKEND_API_KEY?.trim();
  if (apiKey) headers["x-api-key"] = apiKey;
  const res = await fetch(`${baseUrl}${path}`, { headers, cache: "no-store" });
  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json.error || `Backend request failed: ${path}`);
  }
  return (json.data ?? []) as T[];
}

export async function GET(req: NextRequest) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  try {
    const { searchParams } = new URL(req.url);
    const startDate = searchParams.get("startDate") || undefined;
    const endDate = searchParams.get("endDate") || undefined;
    const backendUrl = getBackendApiUrl();

    const [allPurchases, allSales, allExpenses] = backendUrl
      ? await Promise.all([
          fetchBackendJson<Purchase>(backendUrl, "/api/purchases"),
          fetchBackendJson<Sale>(backendUrl, "/api/sales"),
          fetchBackendJson<Expense>(backendUrl, "/api/expenses"),
        ])
      : await Promise.all([listPurchases(), listSales(), listExpenses()]);

    const data = buildDashboardData({
      allPurchases,
      allSales,
      allExpenses,
      startDate,
      endDate,
    });

    return apiOk(data);
  } catch (error) {
    return handleApiError(error);
  }
}
