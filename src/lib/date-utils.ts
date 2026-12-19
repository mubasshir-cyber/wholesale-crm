import {
  format,
  parseISO,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  startOfYear,
  endOfYear,
  subDays,
  isValid,
} from "date-fns";
import { DEFAULT_TIMEZONE } from "@/config/constants";

export type DatePreset =
  | "today"
  | "yesterday"
  | "this_week"
  | "this_month"
  | "this_year"
  | "custom";

export interface DateRange {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

/**
 * Returns current date in Asia/Kolkata as YYYY-MM-DD.
 */
export function getTodayIST(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: DEFAULT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Returns current Date object anchored to today's IST calendar date at local midnight
 * for safe date-fns calendar arithmetic.
 */
export function getISTCalendarDate(): Date {
  return parseISO(getTodayIST());
}

/**
 * Returns current ISO timestamp (UTC ISO-8601).
 */
export function getNowISO(): string {
  return new Date().toISOString();
}

/**
 * Formats an ISO date (YYYY-MM-DD) for display with weekday, e.g., "Sat, 19 Dec 2026".
 */
export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return "-";
  const parsed = parseISO(isoDate);
  if (!isValid(parsed)) return isoDate;
  return format(parsed, "EEE, dd MMM yyyy");
}

/**
 * Returns a human-readable current date string in Asia/Kolkata for the header.
 */
export function getHeaderDateIST(): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: DEFAULT_TIMEZONE,
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date());
}

/**
 * Computes YYYY-MM-DD start and end dates for a given preset in Asia/Kolkata.
 */
export function getDateRangeForPreset(
  preset: DatePreset,
  customStart?: string,
  customEnd?: string
): DateRange {
  const today = getISTCalendarDate();
  const todayStr = format(today, "yyyy-MM-dd");

  switch (preset) {
    case "today":
      return { startDate: todayStr, endDate: todayStr };
    case "yesterday": {
      const y = format(subDays(today, 1), "yyyy-MM-dd");
      return { startDate: y, endDate: y };
    }
    case "this_week": {
      const start = startOfWeek(today, { weekStartsOn: 1 });
      const end = endOfWeek(today, { weekStartsOn: 1 });
      return {
        startDate: format(start, "yyyy-MM-dd"),
        endDate: format(end, "yyyy-MM-dd"),
      };
    }
    case "this_month": {
      const start = startOfMonth(today);
      const end = endOfMonth(today);
      return {
        startDate: format(start, "yyyy-MM-dd"),
        endDate: format(end, "yyyy-MM-dd"),
      };
    }
    case "this_year": {
      const start = startOfYear(today);
      const end = endOfYear(today);
      return {
        startDate: format(start, "yyyy-MM-dd"),
        endDate: format(end, "yyyy-MM-dd"),
      };
    }
    case "custom": {
      const s = customStart && isValid(parseISO(customStart)) ? customStart : todayStr;
      const e = customEnd && isValid(parseISO(customEnd)) ? customEnd : s;
      return s <= e ? { startDate: s, endDate: e } : { startDate: e, endDate: s };
    }
  }
}

export function isDateInRange(date: string, startDate?: string, endDate?: string): boolean {
  if (!date) return false;
  if (startDate && date < startDate) return false;
  if (endDate && date > endDate) return false;
  return true;
}

/**
 * Converts a Google Sheets serial date number (e.g. "46375") to "YYYY-MM-DD",
 * or returns the ISO date string as-is if already formatted.
 */
export function normalizeSheetDate(value: string): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4,6}(\.\d+)?$/.test(trimmed)) {
    const serial = Number(trimmed);
    if (Number.isFinite(serial) && serial > 20000 && serial < 100000) {
      const utcMs = Math.round((serial - 25569) * 86400 * 1000);
      return new Date(utcMs).toISOString().slice(0, 10);
    }
  }
  return trimmed;
}
