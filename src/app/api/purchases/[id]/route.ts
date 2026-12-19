import { NextRequest } from "next/server";
import {
  apiError,
  apiOk,
  handleApiError,
  requireAdminApi,
} from "@/lib/auth/api-response";
import {
  getPurchaseById,
  softDeletePurchase,
  updatePurchase,
} from "@/lib/google-sheets/purchases";
import { purchaseSchema } from "@/lib/validations/purchase";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  try {
    const { id } = await context.params;
    const item = await getPurchaseById(id);
    if (!item) return apiError("Purchase not found", 404);
    return apiOk(item);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = purchaseSchema.parse(body);
    const updated = await updatePurchase(id, parsed);
    if (!updated) return apiError("Purchase not found", 404);
    return apiOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  try {
    const { id } = await context.params;
    const deleted = await softDeletePurchase(id);
    if (!deleted) return apiError("Purchase not found", 404);
    return apiOk({ deleted: true, purchase_id: id });
  } catch (error) {
    return handleApiError(error);
  }
}
