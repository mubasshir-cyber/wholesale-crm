import { NextRequest } from "next/server";
import { apiOk, handleApiError, requireAdminApi } from "@/lib/auth/api-response";
import { proxyToBackend } from "@/lib/backend-proxy";
import { createPurchase, listPurchases } from "@/lib/google-sheets/purchases";
import {
  createPartyLedgerEntriesBatch,
  ensurePartyIdForTrade,
  getPartyBalance,
} from "@/lib/google-sheets/parties";
import { purchaseSchema } from "@/lib/validations/purchase";

export async function GET(req: NextRequest) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  const proxied = await proxyToBackend(req);
  if (proxied) return proxied;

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

  const proxied = await proxyToBackend(req);
  if (proxied) return proxied;

  try {
    const body = await req.json();
    const parsed = purchaseSchema.parse(body);
    const shop = (parsed.shop ?? "").trim() || "Shop 1";
    const partyId = await ensurePartyIdForTrade({
      party_type: "buyer",
      party_id: parsed.buyer_id,
      party_name: parsed.buyer_name,
      shop,
    });
    const prevBalance = partyId
      ? await getPartyBalance("buyer", partyId)
      : 0;
    const advanceAvailable = prevBalance < 0 ? Math.abs(prevBalance) : 0;
    const created = await createPurchase(parsed, advanceAvailable);

    if (partyId && (created.total_amount > 0 || parsed.paid_amount > 0)) {
      if (created.total_amount > 0) {
        await createPartyLedgerEntriesBatch([
          {
            party_type: "buyer",
            party_id: partyId,
            date: created.date,
            entry_type: "bill",
            description: created.product_name
              ? `Purchase: ${created.product_name} (${created.pcs} PCS)`
              : `Purchase Bill (${created.pcs} PCS)`,
            amount: created.total_amount,
            paid_amount: parsed.paid_amount,
            payment_method:
              parsed.paid_amount > 0 ? parsed.payment_method || "Cash" : "",
            notes: created.notes,
            shop: created.shop,
          },
        ]);
      } else {
        await createPartyLedgerEntriesBatch([
          {
            party_type: "buyer",
            party_id: partyId,
            date: created.date,
            entry_type: "payment",
            description: "Payment with Purchase",
            amount: parsed.paid_amount,
            payment_method: parsed.payment_method || "Cash",
            notes: created.notes,
            shop: created.shop,
          },
        ]);
      }
    }

    return apiOk(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
