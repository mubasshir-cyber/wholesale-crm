import { NextRequest } from "next/server";
import {
  apiError,
  apiOk,
  handleApiError,
  requireAdminApi,
} from "@/lib/auth/api-response";
import { proxyToBackend } from "@/lib/backend-proxy";
import {
  softDeletePartyLedgerEntry,
  updatePartyLedgerEntry,
} from "@/lib/google-sheets/parties";
import { partyLedgerSchema } from "@/lib/validations/party";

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
    const parsed = partyLedgerSchema.parse(body);
    const updated = await updatePartyLedgerEntry(id, parsed);
    if (!updated) return apiError("Ledger entry not found", 404);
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
    const deleted = await softDeletePartyLedgerEntry(id);
    if (!deleted) return apiError("Ledger entry not found", 404);
    return apiOk({ deleted: true, ledger_id: id });
  } catch (error) {
    return handleApiError(error);
  }
}
