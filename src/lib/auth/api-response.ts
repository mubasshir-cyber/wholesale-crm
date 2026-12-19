import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { SheetsApiError, SheetsConfigError } from "@/lib/google-sheets/client";
import { BalanceExceededError } from "@/lib/google-sheets/sales";
import { DuplicatePartyError } from "@/lib/google-sheets/parties";

export function apiOk<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data }, { status });
}

export function apiError(message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    { success: false, error: message, ...(details ? { details } : {}) },
    { status }
  );
}

/**
 * Verifies same-origin for mutating requests (CSRF protection).
 */
export function verifySameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // Non-browser clients / same-origin fetch without origin
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (!host) return false;
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}

export async function requireAdminApi(req: NextRequest): Promise<NextResponse | null> {
  if (req.method !== "GET" && req.method !== "HEAD" && !verifySameOrigin(req)) {
    return apiError("Invalid request origin", 403);
  }
  return null;
}

export function handleApiError(error: unknown) {
  if (error instanceof ZodError) {
    const firstIssue = error.issues[0]?.message ?? "Validation failed";
    return apiError(firstIssue, 400, error.issues);
  }
  if (error instanceof BalanceExceededError) {
    return apiError(error.message, 400);
  }
  if (error instanceof DuplicatePartyError) {
    return apiError(error.message, 409);
  }
  if (error instanceof SheetsConfigError) {
    return apiError(error.message, 503);
  }
  if (error instanceof SheetsApiError) {
    return apiError(error.message, error.statusCode);
  }
  console.error("Unhandled API Error:", error);
  const message =
    error instanceof Error ? error.message : "An unexpected error occurred";
  return apiError(message, 500);
}
