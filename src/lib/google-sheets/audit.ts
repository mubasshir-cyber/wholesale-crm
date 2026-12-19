import crypto from "crypto";
import { SHEET_TABS } from "@/config/constants";
import { getNowISO } from "@/lib/date-utils";
import { appendSheetRow } from "@/lib/google-sheets/client";
import type { AuditAction, AuditModule } from "@/types/settings";

export async function recordAuditLog(params: {
  action: AuditAction;
  module: AuditModule;
  recordId: string;
  oldValues?: unknown;
  newValues?: unknown;
}): Promise<void> {
  const logId = crypto.randomUUID();
  const timestamp = getNowISO();
  const oldJson = params.oldValues ? JSON.stringify(params.oldValues) : "";
  const newJson = params.newValues ? JSON.stringify(params.newValues) : "";

  await appendSheetRow(SHEET_TABS.AUDIT_LOG, [
    logId,
    params.action,
    params.module,
    params.recordId,
    oldJson,
    newJson,
    timestamp,
  ]);
}
