import { NextRequest } from "next/server";
import {
  apiError,
  apiOk,
  handleApiError,
  requireAdminApi,
} from "@/lib/auth/api-response";
import { proxyToBackend } from "@/lib/backend-proxy";
import {
  getExpenseById,
  softDeleteExpense,
  updateExpense,
} from "@/lib/google-sheets/expenses";
import { expenseSchema } from "@/lib/validations/expense";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  const proxied = await proxyToBackend(req);
  if (proxied) return proxied;

  try {
    const { id } = await context.params;
    const item = await getExpenseById(id);
    if (!item) return apiError("Expense not found", 404);
    return apiOk(item);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  const proxied = await proxyToBackend(req);
  if (proxied) return proxied;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = expenseSchema.parse(body);
    const updated = await updateExpense(id, parsed);
    if (!updated) return apiError("Expense not found", 404);
    return apiOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdminApi(req);
  if (authError) return authError;

  const proxied = await proxyToBackend(req);
  if (proxied) return proxied;

  try {
    const { id } = await context.params;
    const deleted = await softDeleteExpense(id);
    if (!deleted) return apiError("Expense not found", 404);
    return apiOk({ deleted: true, expense_id: id });
  } catch (error) {
    return handleApiError(error);
  }
}
