import { NextRequest } from "next/server";
import { apiOk, handleApiError, requireAdminApi } from "@/lib/auth/api-response";
import { proxyToBackend } from "@/lib/backend-proxy";
import { getProductSuggestions } from "@/lib/google-sheets/products";

export async function GET(req: NextRequest) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  const proxied = await proxyToBackend(req);
  if (proxied) return proxied;

  try {
    const products = await getProductSuggestions();
    return apiOk(products);
  } catch (error) {
    return handleApiError(error);
  }
}
