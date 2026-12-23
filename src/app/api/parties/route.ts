import { NextRequest } from "next/server";
import {
  apiError,
  apiOk,
  handleApiError,
  requireAdminApi,
} from "@/lib/auth/api-response";
import { proxyToBackend } from "@/lib/backend-proxy";
import {
  createParty,
  listPartiesWithBalances,
} from "@/lib/google-sheets/parties";
import { partySchema } from "@/lib/validations/party";
import type { PartyType } from "@/types/party";

function parsePartyType(raw: string | null): PartyType | null {
  if (raw === "customer" || raw === "buyer") return raw;
  return null;
}

export async function GET(req: NextRequest) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  const proxied = await proxyToBackend(req);
  if (proxied) return proxied;

  try {
    const { searchParams } = new URL(req.url);
    const partyType = parsePartyType(searchParams.get("type"));
    if (!partyType) {
      return apiError("Query parameter 'type' must be 'customer' or 'buyer'", 400);
    }

    const data = await listPartiesWithBalances(partyType);
    return apiOk(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  const proxied = await proxyToBackend(req);
  if (proxied) return proxied;

  try {
    const body = await req.json();
    const parsed = partySchema.parse(body);
    const created = await createParty(parsed);
    return apiOk(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
