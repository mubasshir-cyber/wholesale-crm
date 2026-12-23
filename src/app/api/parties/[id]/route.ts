import { NextRequest } from "next/server";
import {
  apiError,
  apiOk,
  handleApiError,
  requireAdminApi,
} from "@/lib/auth/api-response";
import { proxyToBackend } from "@/lib/backend-proxy";
import { softDeleteParty, updateParty } from "@/lib/google-sheets/parties";
import { partySchema } from "@/lib/validations/party";
import type { PartyType } from "@/types/party";

function parsePartyType(raw: string | null): PartyType | null {
  if (raw === "customer" || raw === "buyer") return raw;
  return null;
}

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
    const parsed = partySchema.parse(body);
    const updated = await updateParty(id, parsed);
    if (!updated) return apiError("Record not found", 404);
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
    const { searchParams } = new URL(req.url);
    const partyType = parsePartyType(searchParams.get("type"));
    if (!partyType) {
      return apiError("Query parameter 'type' must be 'customer' or 'buyer'", 400);
    }

    const deleted = await softDeleteParty(id, partyType);
    if (!deleted) return apiError("Record not found", 404);
    return apiOk({ deleted: true, party_id: id });
  } catch (error) {
    return handleApiError(error);
  }
}
