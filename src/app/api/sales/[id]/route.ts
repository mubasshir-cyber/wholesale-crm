import { NextRequest } from "next/server";
import {
  apiError,
  apiOk,
  handleApiError,
  requireAdminApi,
} from "@/lib/auth/api-response";
import {
  getSaleById,
  softDeleteSale,
  updateSale,
} from "@/lib/google-sheets/sales";
import { saleSchema } from "@/lib/validations/sale";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  try {
    const { id } = await context.params;
    const item = await getSaleById(id);
    if (!item) return apiError("Sale not found", 404);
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
    const parsed = saleSchema.parse(body);
    const updated = await updateSale(id, parsed);
    if (!updated) return apiError("Sale not found", 404);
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
    const deleted = await softDeleteSale(id);
    if (!deleted) return apiError("Sale not found", 404);
    return apiOk({ deleted: true, sale_id: id });
  } catch (error) {
    return handleApiError(error);
  }
}
