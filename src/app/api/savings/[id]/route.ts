import { NextRequest } from "next/server";
import {
  apiError,
  apiOk,
  handleApiError,
  requireAdminApi,
} from "@/lib/auth/api-response";
import { proxyToBackend } from "@/lib/backend-proxy";
import { softDeleteSaving, updateSaving } from "@/lib/google-sheets/savings";
import { savingSchema } from "@/lib/validations/saving";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  const proxied = await proxyToBackend(req);
  if (proxied) return proxied;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = savingSchema.parse(body);
    const updated = await updateSaving(id, parsed);
    if (!updated) return apiError("Saving record not found", 404);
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

  const proxied = await proxyToBackend(req);
  if (proxied) return proxied;

  try {
    const { id } = await context.params;
    const deleted = await softDeleteSaving(id);
    if (!deleted) return apiError("Saving record not found", 404);
    return apiOk({ deleted: true, saving_id: id });
  } catch (error) {
    return handleApiError(error);
  }
}
