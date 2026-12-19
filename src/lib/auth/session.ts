import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { SESSION_COOKIE_NAME } from "@/config/constants";

export interface AdminSessionPayload {
  sub: string;
  role: "admin";
  iat?: number;
  exp?: number;
}

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSessionSecretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "SESSION_SECRET environment variable must be set in production."
      );
    }
    return new TextEncoder().encode("dev-only-wholesale-crm-secret-change-me");
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(username: string): Promise<string> {
  const key = getSessionSecretKey();
  return new SignJWT({ sub: username, role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(key);
}

export async function verifySessionToken(
  token: string
): Promise<AdminSessionPayload | null> {
  try {
    const key = getSessionSecretKey();
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
    });
    if (payload.role !== "admin" || typeof payload.sub !== "string") {
      return null;
    }
    return {
      sub: payload.sub,
      role: "admin",
      iat: payload.iat,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function verifyAdminCredentials(
  username: string,
  password: string
): Promise<{ ok: boolean; error?: string }> {
  const expectedUsername = process.env.ADMIN_USERNAME?.trim() || "admin";
  const passwordHash = process.env.ADMIN_PASSWORD_HASH?.trim();

  if (!passwordHash) {
    return {
      ok: false,
      error:
        "ADMIN_PASSWORD_HASH is not configured. Please set it in .env.local (see README.md).",
    };
  }

  if (username.trim() !== expectedUsername) {
    return { ok: false };
  }

  const matches = await bcrypt.compare(password, passwordHash);
  return { ok: matches };
}

export function getSessionCookieOptions() {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}
