import { NextRequest } from "next/server";
import { apiOk, handleApiError, requireAdminApi } from "@/lib/auth/api-response";
import { proxyToBackend } from "@/lib/backend-proxy";
import {
  createPartyLedgerEntry,
  listPartyLedger,
} from "@/lib/google-sheets/parties";
import { partyLedgerSchema } from "@/lib/validations/party";
import type { PartyType } from "@/types/party";

export async function GET(req: NextRequest) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  const proxied = await proxyToBackend(req);
  if (proxied) return proxied;

  try {
    const { searchParams } = new URL(req.url);
    const rawType = searchParams.get("partyType");
    const partyType: PartyType | undefined =
      rawType === "customer" || rawType === "buyer" ? rawType : undefined;
    const partyId = searchParams.get("partyId") || undefined;

    const entries = await listPartyLedger({ partyType, partyId });
    return apiOk(entries);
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
    const parsed = partyLedgerSchema.parse(body);
    const created = await createPartyLedgerEntry(parsed);
    return apiOk(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
