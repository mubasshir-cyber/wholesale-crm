import { google, sheets_v4 } from "googleapis";
import { SHEET_HEADERS } from "@/config/constants";

export type SheetTabName = keyof typeof SHEET_HEADERS;

export class SheetsConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SheetsConfigError";
  }
}

export class SheetsApiError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = "SheetsApiError";
    this.statusCode = statusCode;
  }
}

let cachedSheetsClient: sheets_v4.Sheets | null = null;
let initializedTabs = new Set<string>();
let initPromise: Promise<void> | null = null;

// In-memory read cache per tab (invalidated immediately on any write)
const READ_CACHE_TTL_MS = 300_000;
const tabReadCache = new Map<
  SheetTabName,
  { rows: string[][]; expiresAt: number }
>();
const inflightReads = new Map<SheetTabName, Promise<string[][]>>();

export function invalidateSheetCache(tab?: SheetTabName): void {
  if (tab) {
    tabReadCache.delete(tab);
  } else {
    tabReadCache.clear();
  }
}

// In-process write serialization mutex to prevent concurrent write conflicts
let writeQueue: Promise<unknown> = Promise.resolve();

export function withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  // Keep queue alive regardless of individual rejection
  writeQueue = next.catch(() => undefined);
  return next;
}

export function getSpreadsheetId(): string {
  const id = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim();
  if (!id) {
    throw new SheetsConfigError(
      "GOOGLE_SHEETS_SPREADSHEET_ID is not configured. Please add it to your .env.local file."
    );
  }
  return id;
}

export function getSheetsClient(): sheets_v4.Sheets {
  if (cachedSheetsClient) return cachedSheetsClient;

  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const rawKey = process.env.GOOGLE_PRIVATE_KEY;

  if (!email || !rawKey) {
    throw new SheetsConfigError(
      "Google Service Account credentials (GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY) are not configured."
    );
  }

  const privateKey = rawKey
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\\n/g, "\n");

  const auth = new google.auth.JWT({
    email,
    key: privateKey,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });

  cachedSheetsClient = google.sheets({ version: "v4", auth });
  return cachedSheetsClient;
}

/**
 * Ensures all 5 required tabs exist in the spreadsheet with their exact header rows.
 */
export async function ensureSpreadsheetInitialized(): Promise<void> {
  const allTabs = Object.keys(SHEET_HEADERS) as SheetTabName[];
  if (allTabs.every((t) => initializedTabs.has(t))) {
    return;
  }

  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    try {
      const sheets = getSheetsClient();
      const spreadsheetId = getSpreadsheetId();

      const meta = await sheets.spreadsheets.get({
        spreadsheetId,
        fields: "sheets.properties.title",
      });

      const existingTitles = new Set(
        (meta.data.sheets ?? [])
          .map((s) => s.properties?.title)
          .filter((t): t is string => Boolean(t))
      );

      const missingTabs = allTabs.filter((t) => !existingTitles.has(t));

      if (missingTabs.length > 0) {
        await sheets.spreadsheets.batchUpdate({
          spreadsheetId,
          requestBody: {
            requests: missingTabs.map((title) => ({
              addSheet: { properties: { title } },
            })),
          },
        });
      }

      // Batch-read row 1 of all tabs to verify headers
      const headerRanges = allTabs.map((t) => `${t}!1:1`);
      const headerResp = await sheets.spreadsheets.values.batchGet({
        spreadsheetId,
        ranges: headerRanges,
      });

      const valueRanges = headerResp.data.valueRanges ?? [];
      const headersToWrite: { range: string; values: string[][] }[] = [];

      allTabs.forEach((tab, idx) => {
        const expected = [...SHEET_HEADERS[tab]];
        const current = (valueRanges[idx]?.values?.[0] ?? []) as string[];
        const matches =
          current.length >= expected.length &&
          expected.every((h, i) => current[i] === h);

        if (!matches) {
          headersToWrite.push({
            range: `${tab}!A1`,
            values: [expected],
          });
        }
      });

      if (headersToWrite.length > 0) {
        await sheets.spreadsheets.values.batchUpdate({
          spreadsheetId,
          requestBody: {
            valueInputOption: "RAW",
            data: headersToWrite,
          },
        });
      }

      allTabs.forEach((t) => initializedTabs.add(t));
    } catch (error) {
      if (error instanceof SheetsConfigError) throw error;
      const msg =
        error instanceof Error ? error.message : "Failed to initialize Google Sheets";
      throw new SheetsApiError(`Google Sheets initialization failed: ${msg}`);
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

/**
 * Reads all data rows (excluding header row 1) from a tab, using a short-lived
 * in-memory cache that is invalidated immediately on writes.
 */
export async function readSheetRows(tab: SheetTabName): Promise<string[][]> {
  const cached = tabReadCache.get(tab);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.rows;
  }

  const inflight = inflightReads.get(tab);
  if (inflight) {
    return inflight;
  }

  const promise = (async () => {
    await ensureSpreadsheetInitialized();
    try {
      const sheets = getSheetsClient();
      const spreadsheetId = getSpreadsheetId();
      const resp = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: `${tab}!A2:Z`,
        valueRenderOption: "UNFORMATTED_VALUE",
      });
      const rows = (resp.data.values ?? []).map((row) =>
        row.map((cell) => (cell === null || cell === undefined ? "" : String(cell)))
      );
      tabReadCache.set(tab, {
        rows,
        expiresAt: Date.now() + READ_CACHE_TTL_MS,
      });
      return rows;
    } catch (error) {
      if (error instanceof SheetsConfigError || error instanceof SheetsApiError) {
        throw error;
      }
      const msg = error instanceof Error ? error.message : "Unknown error";
      throw new SheetsApiError(`Failed to read ${tab}: ${msg}`);
    } finally {
      inflightReads.delete(tab);
    }
  })();

  inflightReads.set(tab, promise);
  return promise;
}

/**
 * Warms the server-side read cache for multiple tabs in a single Google Sheets batchGet call.
 */
export async function preloadTabs(tabs: SheetTabName[]): Promise<void> {
  const now = Date.now();
  const missing = tabs.filter((t) => {
    const cached = tabReadCache.get(t);
    return !cached || cached.expiresAt <= now;
  });
  if (missing.length === 0) return;

  await ensureSpreadsheetInitialized();
  const sheets = getSheetsClient();
  const spreadsheetId = getSpreadsheetId();
  const resp = await sheets.spreadsheets.values.batchGet({
    spreadsheetId,
    ranges: missing.map((t) => `${t}!A2:Z`),
    valueRenderOption: "UNFORMATTED_VALUE",
  });

  const valueRanges = resp.data.valueRanges ?? [];
  const expiresAt = Date.now() + READ_CACHE_TTL_MS;
  missing.forEach((tab, idx) => {
    const rawValues = valueRanges[idx]?.values ?? [];
    const rows = rawValues.map((row) =>
      row.map((cell) => (cell === null || cell === undefined ? "" : String(cell)))
    );
    tabReadCache.set(tab, { rows, expiresAt });
  });
}

/**
 * Appends one or more rows to a tab in a single API call.
 * Must be called inside withWriteLock for mutations.
 */
export async function appendSheetRows(
  tab: SheetTabName,
  rows: (string | number | boolean)[][]
): Promise<void> {
  if (rows.length === 0) return;
  await ensureSpreadsheetInitialized();
  try {
    const sheets = getSheetsClient();
    const spreadsheetId = getSpreadsheetId();
    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `${tab}!A:Z`,
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: rows,
      },
    });
    invalidateSheetCache(tab);
  } catch (error) {
    if (error instanceof SheetsConfigError || error instanceof SheetsApiError) {
      throw error;
    }
    const msg = error instanceof Error ? error.message : "Unknown error";
    throw new SheetsApiError(`Failed to append to ${tab}: ${msg}`);
  }
}

/**
 * Appends a single row to a tab. Must be called inside withWriteLock for mutations.
 */
export async function appendSheetRow(
  tab: SheetTabName,
  row: (string | number | boolean)[]
): Promise<void> {
  return appendSheetRows(tab, [row]);
}

/**
 * Updates a specific 1-indexed sheet row number (row >= 2).
 */
export async function updateSheetRow(
  tab: SheetTabName,
  rowNumber: number,
  row: (string | number | boolean)[]
): Promise<void> {
  await ensureSpreadsheetInitialized();
  try {
    const sheets = getSheetsClient();
    const spreadsheetId = getSpreadsheetId();
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${tab}!A${rowNumber}`,
      valueInputOption: "RAW",
      requestBody: {
        values: [row],
      },
    });
    invalidateSheetCache(tab);
  } catch (error) {
    if (error instanceof SheetsConfigError || error instanceof SheetsApiError) {
      throw error;
    }
    const msg = error instanceof Error ? error.message : "Unknown error";
    throw new SheetsApiError(`Failed to update ${tab} row ${rowNumber}: ${msg}`);
  }
}

/**
 * Reset internal cache (useful in tests).
 */
export function resetSheetsClientCache(): void {
  cachedSheetsClient = null;
  initializedTabs = new Set<string>();
  initPromise = null;
  tabReadCache.clear();
}
