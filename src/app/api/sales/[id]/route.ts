import { NextRequest } from "next/server";
import {
  apiError,
  apiOk,
  handleApiError,
  requireAdminApi,
} from "@/lib/auth/api-response";
import { proxyToBackend } from "@/lib/backend-proxy";
import {
  getSaleById,
  softDeleteSale,
  updateSale,
} from "@/lib/google-sheets/sales";
import {
  createPartyLedgerEntriesBatch,
  ensurePartyIdForTrade,
} from "@/lib/google-sheets/parties";
import { roundCurrency } from "@/lib/utils";
import { saleSchema } from "@/lib/validations/sale";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  const proxied = await proxyToBackend(req);
  if (proxied) return proxied;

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

  const proxied = await proxyToBackend(req);
  if (proxied) return proxied;

  try {
    const { id } = await context.params;
    const before = await getSaleById(id);
    if (!before) return apiError("Sale not found", 404);

    const body = await req.json();
    const parsed = saleSchema.parse(body);
    const updated = await updateSale(id, parsed);
    if (!updated) return apiError("Sale not found", 404);

    const partyId = await ensurePartyIdForTrade({
      party_type: "customer",
      party_id: parsed.customer_id,
      party_name: updated.customer_name,
      shop: updated.shop,
    });

    if (partyId) {
      if (!before.customer_name.trim() && updated.total_amount > 0) {
        await createPartyLedgerEntriesBatch([
          {
            party_type: "customer",
            party_id: partyId,
            date: updated.date,
            entry_type: "bill",
            description: updated.product_name
              ? `Sale: ${updated.product_name} (${updated.pcs} PCS)`
              : `Sales Bill (${updated.pcs} PCS)`,
            amount: updated.total_amount,
            paid_amount: parsed.paid_amount,
            payment_method:
              parsed.paid_amount > 0 ? parsed.payment_method || "Cash" : "",
            notes: updated.notes,
            shop: updated.shop,
          },
        ]);
      } else {
        const deltaPaid = roundCurrency(
          parsed.paid_amount - (before.paid_amount || 0)
        );
        if (deltaPaid > 0) {
          await createPartyLedgerEntriesBatch([
            {
              party_type: "customer",
              party_id: partyId,
              date: updated.date,
              entry_type: "payment",
              description: "Payment with Sale",
              amount: deltaPaid,
              payment_method: parsed.payment_method || "Cash",
              notes: updated.notes,
              shop: updated.shop,
            },
          ]);
        }
      }
    }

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
    const deleted = await softDeleteSale(id);
    if (!deleted) return apiError("Sale not found", 404);
    return apiOk({ deleted: true, sale_id: id });
  } catch (error) {
    return handleApiError(error);
  }
}
