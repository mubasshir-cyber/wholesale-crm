import { describe, it, expect, beforeEach } from "vitest";
import bcrypt from "bcryptjs";
import {
  signSessionToken,
  verifyAdminCredentials,
  verifySessionToken,
} from "@/lib/auth/session";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  recordFailedLoginAttempt,
} from "@/lib/auth/rate-limit";

describe("Authentication & Rate Limiting", () => {
  beforeEach(() => {
    process.env.SESSION_SECRET = "test-secret-key-for-vitest-32-chars-min";
    process.env.ADMIN_USERNAME = "admin";
    process.env.ADMIN_PASSWORD_HASH = bcrypt.hashSync("StrongPass123!", 4);
  });

  it("signs and verifies JWT session tokens", async () => {
    const token = await signSessionToken("admin");
    const payload = await verifySessionToken(token);
    expect(payload).not.toBeNull();
    expect(payload?.sub).toBe("admin");
    expect(payload?.role).toBe("admin");

    const invalid = await verifySessionToken(`${token}tampered`);
    expect(invalid).toBeNull();
  });

  it("verifies admin password against bcrypt hash", async () => {
    const valid = await verifyAdminCredentials("admin", "StrongPass123!");
    expect(valid.ok).toBe(true);

    const wrongPass = await verifyAdminCredentials("admin", "wrong");
    expect(wrongPass.ok).toBe(false);

    const wrongUser = await verifyAdminCredentials("other", "StrongPass123!");
    expect(wrongUser.ok).toBe(false);
  });

  it("enforces login rate limiting after 5 failed attempts", () => {
    const key = "test-ip";
    clearLoginRateLimit(key);

    for (let i = 0; i < 5; i++) {
      expect(checkLoginRateLimit(key).allowed).toBe(true);
      recordFailedLoginAttempt(key);
    }

    const blocked = checkLoginRateLimit(key);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    clearLoginRateLimit(key);
    expect(checkLoginRateLimit(key).allowed).toBe(true);
  });
});
