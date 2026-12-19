import { NextRequest } from "next/server";
import { apiError, apiOk, verifySameOrigin } from "@/lib/auth/api-response";
import { SESSION_COOKIE_NAME } from "@/config/constants";

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return apiError("Invalid request origin", 403);
  }
  const res = apiOk({ authenticated: false });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
