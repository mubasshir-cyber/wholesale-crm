import {
  APP_VERSION,
  DEFAULT_CURRENCY,
  DEFAULT_CURRENCY_SYMBOL,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_SETTINGS,
  DEFAULT_TIMEZONE,
  SHEET_TABS,
} from "@/config/constants";
import {
  appendSheetRow,
  ensureSpreadsheetInitialized,
  getSheetsClient,
  getSpreadsheetId,
  readSheetRows,
  withWriteLock,
} from "@/lib/google-sheets/client";
import { recordAuditLog } from "@/lib/google-sheets/audit";
import type { AppSettings } from "@/types/settings";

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

  return {
    business_name: map.get("business_name") || DEFAULT_SETTINGS.business_name,
    logo_url: map.get("logo_url") || DEFAULT_SETTINGS.logo_url,
    currency: map.get("currency") || DEFAULT_CURRENCY,
    currency_symbol: map.get("currency_symbol") || DEFAULT_CURRENCY_SYMBOL,
    timezone: map.get("timezone") || DEFAULT_TIMEZONE,
    expense_categories: categories,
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
}): Promise<AppSettings> {
  return withWriteLock(async () => {
    await ensureSpreadsheetInitialized();
    const current = await getSettingsInternal();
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
      ["application_version", updated.application_version],
    ];

    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${SHEET_TABS.SETTINGS}!A2:B8`,
      valueInputOption: "RAW",
      requestBody: {
        values: rows,
      },
    });

    await recordAuditLog({
      action: "UPDATE",
      module: "Settings",
      recordId: "global-settings",
      oldValues: current,
      newValues: updated,
    });

    return updated;
  });
}

async function getSettingsInternal(): Promise<AppSettings> {
  const rows = await readSheetRows(SHEET_TABS.SETTINGS);
  if (rows.length === 0) return { ...DEFAULT_SETTINGS };
  return rowsToSettings(rows);
}
