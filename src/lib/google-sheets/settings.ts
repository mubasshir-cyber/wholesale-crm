import {
  APP_VERSION,
  DEFAULT_CURRENCY,
  DEFAULT_CURRENCY_SYMBOL,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_SETTINGS,
  DEFAULT_SHOPS,
  DEFAULT_TIMEZONE,
  SHEET_HEADERS,
  SHEET_TABS,
} from "@/config/constants";
import {
  appendSheetRow,
  ensureSpreadsheetInitialized,
  getSheetsClient,
  getSpreadsheetId,
  invalidateSheetCache,
  readSheetRows,
  withWriteLock,
} from "@/lib/google-sheets/client";
import { recordAuditLog } from "@/lib/google-sheets/audit";
import type { AppSettings, ShopProfile } from "@/types/settings";

function rowsToSettings(rows: string[][]): AppSettings {
  const map = new Map<string, string>();
  for (const row of rows) {
    if (row[0]) {
      map.set(row[0], row[1] ?? "");
    }
  }

  let categories: string[] = [...DEFAULT_EXPENSE_CATEGORIES];
  const rawCats = map.get("expense_categories");
  if (rawCats) {
    try {
      const parsed = JSON.parse(rawCats);
      if (Array.isArray(parsed) && parsed.length > 0) {
        categories = parsed.map((c) => String(c).trim()).filter(Boolean);
      }
    } catch {
      categories = rawCats
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
    }
  }

  let shops: string[] = [...DEFAULT_SHOPS];
  const rawShops = map.get("shops");
  if (rawShops) {
    try {
      const parsed = JSON.parse(rawShops);
      if (Array.isArray(parsed) && parsed.length > 0) {
        shops = parsed.map((s) => String(s).trim()).filter(Boolean);
      }
    } catch {
      shops = rawShops
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  let shopProfiles: Record<string, ShopProfile> = {};
  const rawProfiles = map.get("shop_profiles");
  if (rawProfiles) {
    try {
      const parsed = JSON.parse(rawProfiles);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        shopProfiles = parsed as Record<string, ShopProfile>;
      }
    } catch {
      shopProfiles = {};
    }
  }

  return {
    business_name: map.get("business_name") || DEFAULT_SETTINGS.business_name,
    logo_url: map.get("logo_url") || DEFAULT_SETTINGS.logo_url,
    currency: map.get("currency") || DEFAULT_CURRENCY,
    currency_symbol: map.get("currency_symbol") || DEFAULT_CURRENCY_SYMBOL,
    timezone: map.get("timezone") || DEFAULT_TIMEZONE,
    expense_categories: categories,
    shops,
    shop_profiles: shopProfiles,
    application_version: map.get("application_version") || APP_VERSION,
  };
}

export async function getSettings(): Promise<AppSettings> {
  const rows = await readSheetRows(SHEET_TABS.SETTINGS);
  if (rows.length === 0) {
    // Auto-seed default settings on first read
    await withWriteLock(async () => {
      const recheck = await readSheetRows(SHEET_TABS.SETTINGS);
      if (recheck.length === 0) {
        const entries: [string, string][] = [
          ["business_name", DEFAULT_SETTINGS.business_name],
          ["logo_url", DEFAULT_SETTINGS.logo_url],
          ["currency", DEFAULT_SETTINGS.currency],
          ["currency_symbol", DEFAULT_SETTINGS.currency_symbol],
          ["timezone", DEFAULT_SETTINGS.timezone],
          [
            "expense_categories",
            JSON.stringify(DEFAULT_SETTINGS.expense_categories),
          ],
          ["shops", JSON.stringify(DEFAULT_SETTINGS.shops)],
          ["shop_profiles", JSON.stringify({})],
          ["application_version", DEFAULT_SETTINGS.application_version],
        ];
        for (const [k, v] of entries) {
          await appendSheetRow(SHEET_TABS.SETTINGS, [k, v]);
        }
      }
    });
    return { ...DEFAULT_SETTINGS };
  }
  return rowsToSettings(rows);
}

export async function updateSettings(partial: {
  business_name?: string;
  logo_url?: string;
  expense_categories?: string[];
  shops?: string[];
  shop_profiles?: Record<string, ShopProfile>;
}): Promise<AppSettings> {
  return withWriteLock(async () => {
    await ensureSpreadsheetInitialized();
    const current = await getSettingsInternal();
    const nextShops = partial.shops
      ? Array.from(new Set(partial.shops.map((s) => s.trim()).filter(Boolean)))
      : current.shops;

    const rawProfiles =
      partial.shop_profiles !== undefined
        ? partial.shop_profiles
        : current.shop_profiles ?? {};
    const cleanedProfiles: Record<string, ShopProfile> = {};
    for (const shopName of nextShops) {
      const prof = rawProfiles[shopName];
      if (prof) {
        cleanedProfiles[shopName] = {
          business_name: prof.business_name?.trim() || undefined,
          logo_url: prof.logo_url?.trim() || undefined,
          expense_categories: prof.expense_categories
            ? Array.from(
                new Set(
                  prof.expense_categories.map((c) => c.trim()).filter(Boolean)
                )
              )
            : undefined,
        };
      }
    }

    const updated: AppSettings = {
      ...current,
      business_name: partial.business_name
        ? partial.business_name.trim()
        : current.business_name,
      logo_url:
        partial.logo_url !== undefined
          ? partial.logo_url.trim() || DEFAULT_SETTINGS.logo_url
          : current.logo_url,
      expense_categories: partial.expense_categories
        ? Array.from(
            new Set(
              partial.expense_categories.map((c) => c.trim()).filter(Boolean)
            )
          )
        : current.expense_categories,
      shops: nextShops,
      shop_profiles: cleanedProfiles,
    };

    const sheets = getSheetsClient();
    const spreadsheetId = getSpreadsheetId();
    const rows: [string, string][] = [
      ["business_name", updated.business_name],
      ["logo_url", updated.logo_url],
      ["currency", updated.currency],
      ["currency_symbol", updated.currency_symbol],
      ["timezone", updated.timezone],
      ["expense_categories", JSON.stringify(updated.expense_categories)],
      ["shops", JSON.stringify(updated.shops)],
      ["shop_profiles", JSON.stringify(updated.shop_profiles ?? {})],
      ["application_version", updated.application_version],
    ];

    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${SHEET_TABS.SETTINGS}!A2:B10`,
      valueInputOption: "RAW",
      requestBody: {
        values: rows,
      },
    });

    // Propagate any shop renames (e.g. "Shop 1" -> "AD Collection") to existing sheet rows
    if (partial.shops) {
      const renames: { from: string; to: string; isFirstShop: boolean }[] = [];
      const minLen = Math.min(current.shops.length, updated.shops.length);
      for (let i = 0; i < minLen; i++) {
        const from = current.shops[i];
        const to = updated.shops[i];
        if (from && to && from !== to && !current.shops.includes(to)) {
          renames.push({ from, to, isFirstShop: i === 0 });
        }
      }
      if (renames.length > 0) {
        await renameShopsAcrossTabs(renames);
      }
    }

    await recordAuditLog({
      action: "UPDATE",
      module: "Settings",
      recordId: "global-settings",
      oldValues: current,
      newValues: updated,
    });

    invalidateSheetCache();

    return updated;
  });
}

async function renameShopsAcrossTabs(
  renames: { from: string; to: string; isFirstShop: boolean }[]
) {
  const tabs = [
    SHEET_TABS.PURCHASES,
    SHEET_TABS.SALES,
    SHEET_TABS.EXPENSES,
    SHEET_TABS.CUSTOMERS,
    SHEET_TABS.BUYERS,
    SHEET_TABS.PARTY_LEDGER,
    SHEET_TABS.SAVINGS,
  ] as const;

  const sheets = getSheetsClient();
  const spreadsheetId = getSpreadsheetId();

  await Promise.all(
    tabs.map(async (tab) => {
      const rows = await readSheetRows(tab);
      if (rows.length === 0) return;

      const shopColIdx = SHEET_HEADERS[tab].length - 1;
      const colLetter = String.fromCharCode(65 + shopColIdx);
      let changed = false;

      const nextColValues = rows.map((row) => {
        const currentVal = (row[shopColIdx] ?? "").trim();
        const match = renames.find(
          (r) => currentVal === r.from || (r.isFirstShop && currentVal === "")
        );
        if (match) {
          changed = true;
          return [match.to];
        }
        return [currentVal];
      });

      if (changed) {
        await sheets.spreadsheets.values.update({
          spreadsheetId,
          range: `${tab}!${colLetter}2:${colLetter}${rows.length + 1}`,
          valueInputOption: "RAW",
          requestBody: { values: nextColValues },
        });
      }
    })
  );
}

async function getSettingsInternal(): Promise<AppSettings> {
  const rows = await readSheetRows(SHEET_TABS.SETTINGS);
  if (rows.length === 0) return { ...DEFAULT_SETTINGS };
  return rowsToSettings(rows);
}
