import { NextRequest } from "next/server";
import { apiOk, handleApiError, requireAdminApi } from "@/lib/auth/api-response";
import { createPurchase, listPurchases } from "@/lib/google-sheets/purchases";
import { purchaseSchema } from "@/lib/validations/purchase";

export async function GET(req: NextRequest) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  try {
    const { searchParams } = new URL(req.url);
    const startDate = searchParams.get("startDate") || undefined;
    const endDate = searchParams.get("endDate") || undefined;

    const purchases = await listPurchases({ startDate, endDate });
    return apiOk(purchases);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  try {
    const body = await req.json();
    const parsed = purchaseSchema.parse(body);
    const created = await createPurchase(parsed);
    return apiOk(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
