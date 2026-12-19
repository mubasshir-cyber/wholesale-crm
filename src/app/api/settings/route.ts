import { NextRequest } from "next/server";
import { apiOk, handleApiError, requireAdminApi } from "@/lib/auth/api-response";
import { getSettings, updateSettings } from "@/lib/google-sheets/settings";
import { settingsSchema } from "@/lib/validations/settings";

export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  try {
    const settings = await getSettings();
    return apiOk(settings);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  try {
    const body = await req.json();
    const parsed = settingsSchema.parse(body);
    const updated = await updateSettings(parsed);
    return apiOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
