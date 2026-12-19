import { NextRequest } from "next/server";
import { apiOk, handleApiError, requireAdminApi } from "@/lib/auth/api-response";
import { createSale, listSales } from "@/lib/google-sheets/sales";
import { saleSchema } from "@/lib/validations/sale";

export async function GET(req: NextRequest) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  try {
    const { searchParams } = new URL(req.url);
    const startDate = searchParams.get("startDate") || undefined;
    const endDate = searchParams.get("endDate") || undefined;

    const sales = await listSales({ startDate, endDate });
    return apiOk(sales);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  try {
    const body = await req.json();
    const parsed = saleSchema.parse(body);
    const created = await createSale(parsed);
    return apiOk(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
