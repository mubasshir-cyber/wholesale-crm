import crypto from "crypto";
import { SHEET_TABS } from "@/config/constants";
import { getNowISO } from "@/lib/date-utils";
import { appendSheetRow, withWriteLock } from "@/lib/google-sheets/client";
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

  const row = [
    logId,
    params.action,
    params.module,
    params.recordId,
    oldJson,
    newJson,
    timestamp,
  ];

  // In tests, await synchronously so assertions can inspect Audit_Log immediately.
  // In production/dev, queue in background so user saves return immediately.
  if (process.env.VITEST) {
    await appendSheetRow(SHEET_TABS.AUDIT_LOG, row);
    return;
  }

  void withWriteLock(() => appendSheetRow(SHEET_TABS.AUDIT_LOG, row)).catch(
    (err) => console.error("Background Audit_Log error:", err)
  );
}
