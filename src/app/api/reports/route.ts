import { NextRequest } from "next/server";
import { apiOk, handleApiError, requireAdminApi } from "@/lib/auth/api-response";
import { getBackendApiUrl } from "@/lib/backend-proxy";
import { listPurchases } from "@/lib/google-sheets/purchases";
import { listSales } from "@/lib/google-sheets/sales";
import { listExpenses } from "@/lib/google-sheets/expenses";
import { buildReportData } from "@/lib/calculations/analytics";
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

    const qs = new URLSearchParams();
    if (startDate) qs.set("startDate", startDate);
    if (endDate) qs.set("endDate", endDate);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";

    const [purchases, sales, expenses] = backendUrl
      ? await Promise.all([
          fetchBackendJson<Purchase>(backendUrl, `/api/purchases${suffix}`),
          fetchBackendJson<Sale>(backendUrl, `/api/sales${suffix}`),
          fetchBackendJson<Expense>(backendUrl, `/api/expenses${suffix}`),
        ])
      : await Promise.all([
          listPurchases({ startDate, endDate }),
          listSales({ startDate, endDate }),
          listExpenses({ startDate, endDate }),
        ]);

    const report = buildReportData({ purchases, sales, expenses });
    return apiOk(report);
  } catch (error) {
    return handleApiError(error);
  }
}
