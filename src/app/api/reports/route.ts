import { NextRequest } from "next/server";
import { apiOk, handleApiError, requireAdminApi } from "@/lib/auth/api-response";
import { listPurchases } from "@/lib/google-sheets/purchases";
import { listSales } from "@/lib/google-sheets/sales";
import { listExpenses } from "@/lib/google-sheets/expenses";
import { buildReportData } from "@/lib/calculations/analytics";

export async function GET(req: NextRequest) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  try {
    const { searchParams } = new URL(req.url);
    const startDate = searchParams.get("startDate") || undefined;
    const endDate = searchParams.get("endDate") || undefined;

    const [purchases, sales, expenses] = await Promise.all([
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
