import { NextRequest, NextResponse } from "next/server";

export function getBackendApiUrl(): string | null {
  const url = process.env.BACKEND_API_URL?.trim();
  return url ? url.replace(/\/+$/, "") : null;
}

/**
 * Forwards an API request to the external NestJS + PostgreSQL backend when
 * BACKEND_API_URL is configured. Returns null when running without it.
 */
export async function proxyToBackend(
  req: NextRequest,
  targetPath?: string
): Promise<NextResponse | null> {
  const baseUrl = getBackendApiUrl();
  if (!baseUrl) return null;

  const url = new URL(req.url);
  const path = targetPath ?? `${url.pathname}${url.search}`;
  const targetUrl = `${baseUrl}${path}`;

  const headers: Record<string, string> = {};
  const contentType = req.headers.get("content-type");
  if (contentType) headers["content-type"] = contentType;

  const apiKey = process.env.BACKEND_API_KEY?.trim();
  if (apiKey) headers["x-api-key"] = apiKey;

  const method = req.method.toUpperCase();
  const body =
    method === "GET" || method === "HEAD" ? undefined : await req.text();

  try {
    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body,
      cache: "no-store",
    });

    const text = await upstream.text();
    try {
      const json = JSON.parse(text);
      return NextResponse.json(json, { status: upstream.status });
    } catch {
      return new NextResponse(text, { status: upstream.status });
    }
  } catch (error) {
    const msg =
      error instanceof Error ? error.message : "Backend connection failed";
    return NextResponse.json(
      { success: false, error: `NestJS backend error: ${msg}` },
      { status: 502 }
    );
  }
}
