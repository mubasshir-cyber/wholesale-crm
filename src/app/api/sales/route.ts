import { NextRequest } from "next/server";
import { apiOk, handleApiError, requireAdminApi } from "@/lib/auth/api-response";
import { proxyToBackend } from "@/lib/backend-proxy";
import { createSale, listSales } from "@/lib/google-sheets/sales";
import {
  createPartyLedgerEntriesBatch,
  ensurePartyIdForTrade,
  getPartyBalance,
} from "@/lib/google-sheets/parties";
import { saleSchema } from "@/lib/validations/sale";

export async function GET(req: NextRequest) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  const proxied = await proxyToBackend(req);
  if (proxied) return proxied;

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

  const proxied = await proxyToBackend(req);
  if (proxied) return proxied;

  try {
    const body = await req.json();
    const parsed = saleSchema.parse(body);
    const shop = (parsed.shop ?? "").trim() || "Shop 1";
    const partyId = await ensurePartyIdForTrade({
      party_type: "customer",
      party_id: parsed.customer_id,
      party_name: parsed.customer_name,
      shop,
    });
    const prevBalance = partyId
      ? await getPartyBalance("customer", partyId)
      : 0;
    const advanceAvailable = prevBalance < 0 ? Math.abs(prevBalance) : 0;
    const created = await createSale(parsed, advanceAvailable);

    if (partyId && (created.total_amount > 0 || parsed.paid_amount > 0)) {
      if (created.total_amount > 0) {
        await createPartyLedgerEntriesBatch([
          {
            party_type: "customer",
            party_id: partyId,
            date: created.date,
            entry_type: "bill",
            description: created.product_name
              ? `Sale: ${created.product_name} (${created.pcs} PCS)`
              : `Sales Bill (${created.pcs} PCS)`,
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
            party_type: "customer",
            party_id: partyId,
            date: created.date,
            entry_type: "payment",
            description: "Payment with Sale",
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
