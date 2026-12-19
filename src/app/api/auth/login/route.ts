import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError, verifySameOrigin } from "@/lib/auth/api-response";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  recordFailedLoginAttempt,
} from "@/lib/auth/rate-limit";
import {
  getSessionCookieOptions,
  signSessionToken,
  verifyAdminCredentials,
} from "@/lib/auth/session";
import { loginSchema } from "@/lib/validations/auth";

function getClientKey(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "local-admin";
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return apiError("Invalid request origin", 403);
  }

  const clientKey = getClientKey(req);
  const limit = checkLoginRateLimit(clientKey);
  if (!limit.allowed) {
    return apiError(
      `Too many login attempts. Please try again in ${Math.ceil(
        (limit.retryAfterSeconds ?? 60) / 60
      )} minute(s).`,
      429
    );
  }

  try {
    const body = await req.json();
    const { username, password } = loginSchema.parse(body);

    const check = await verifyAdminCredentials(username, password);
    if (check.error) {
      return apiError(check.error, 503);
    }

    if (!check.ok) {
      recordFailedLoginAttempt(clientKey);
      return apiError("Invalid username or password", 401);
    }

    clearLoginRateLimit(clientKey);
    const token = await signSessionToken(username);
    const res = apiOk({ authenticated: true, username });
    res.cookies.set(getSessionCookieOptions().name, token, getSessionCookieOptions());
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
