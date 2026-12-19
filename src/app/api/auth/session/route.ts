import { apiOk } from "@/lib/auth/api-response";
import { getAdminSession } from "@/lib/auth/session";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return apiOk({ authenticated: false, user: null });
  }
  return apiOk({
    authenticated: true,
    user: { username: session.sub, role: session.role },
  });
}
