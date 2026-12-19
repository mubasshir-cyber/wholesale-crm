import { listPurchases } from "@/lib/google-sheets/purchases";
import { listSales } from "@/lib/google-sheets/sales";
import { normalizeProductName } from "@/lib/utils";

/**
 * Returns unique, whitespace-normalized product names used across Purchases & Sales
 * (case-insensitive deduplication).
 */
export async function getProductSuggestions(): Promise<string[]> {
  const [purchases, sales] = await Promise.all([listPurchases(), listSales()]);
  const seen = new Map<string, string>();

  for (const item of [...sales, ...purchases]) {
    const normalized = normalizeProductName(item.product_name);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, normalized);
    }
  }

  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}
