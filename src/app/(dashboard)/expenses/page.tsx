"use client";

import React from "react";
import { useForm, Controller } from "react-hook-form";
import {
  Plus,
  Search,
  ArrowUpDown,
  Pencil,
  Trash2,
  FileSpreadsheet,
  FileText,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/state-blocks";
import { DeleteConfirmDialog } from "@/components/forms/DeleteConfirmDialog";
import { DataPagination } from "@/components/tables/DataPagination";
import { formatDisplayDate, getTodayIST } from "@/lib/date-utils";
import { useAppSettings } from "@/components/layout/SettingsContext";
import { formatINR, formatNumber, roundCurrency } from "@/lib/utils";
import {
  getClientCache,
  invalidateClientCache,
  setClientCache,
} from "@/lib/client-cache";
import {
  exportExpensesToExcel,
  exportExpensesToPDF,
} from "@/lib/exports/export-utils";
import { expenseSchema } from "@/lib/validations/expense";
import {
  DEFAULT_EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
} from "@/config/constants";
import type { Expense } from "@/types/expense";

interface ExpenseFormValues {
  date: string;
  category: string;
  description: string;
  amount: number;
  payment_method: string;
  notes: string;
}

const PAGE_SIZE = 10;

export default function ExpensesPage() {
  const { settings, activeSettings, activeShop } = useAppSettings();
  const [expenses, setExpenses] = React.useState<Expense[]>([]);
  const [itemShop, setItemShop] = React.useState("Shop 1");
  const categories = activeSettings.expense_categories;
  const modalCategories = React.useMemo(() => {
    const shopCats = settings.shop_profiles?.[itemShop]?.expense_categories;
    return shopCats && shopCats.length > 0
      ? shopCats
      : settings.expense_categories;
  }, [settings, itemShop]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Filters
  const [search, setSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [sortDir, setSortDir] = React.useState<"desc" | "asc">("desc");
  const [page, setPage] = React.useState(1);

  // Dialogs
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<Expense | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Expense | null>(null);

  const form = useForm<ExpenseFormValues>({
    defaultValues: {
      date: "",
      category: DEFAULT_EXPENSE_CATEGORIES[0],
      description: "",
      amount: 0,
      payment_method: "",
      notes: "",
    },
  });

  const fetchData = React.useCallback(async () => {
    const cached = getClientCache<Expense[]>("/api/expenses");
    if (cached) {
      setExpenses(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const [expRes, setRes] = await Promise.all([
        fetch("/api/expenses"),
        fetch("/api/settings"),
      ]);
      const expJson = await expRes.json();
      if (!expRes.ok || !expJson.success) {
        throw new Error(expJson.error || "Failed to load expenses");
      }
      const nextExpenses = expJson.data ?? [];
      setExpenses(nextExpenses);
      setClientCache("/api/expenses", nextExpenses);
    } catch (err) {
      if (!cached) {
        setError(err instanceof Error ? err.message : "Failed to load data");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void fetchData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchData]);

  const filteredExpenses = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = expenses.filter((item) => {
      if (activeShop !== "all" && (item.shop || "Shop 1") !== activeShop) {
        return false;
      }
      if (
        q &&
        !item.description.toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q) &&
        !item.notes.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }
      if (startDate && item.date < startDate) return false;
      if (endDate && item.date > endDate) return false;
      return true;
    });

    return list.sort((a, b) =>
      sortDir === "desc"
        ? b.date.localeCompare(a.date)
        : a.date.localeCompare(b.date)
    );
  }, [expenses, activeShop, search, categoryFilter, startDate, endDate, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredExpenses.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedExpenses = React.useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredExpenses.slice(start, start + PAGE_SIZE);
  }, [filteredExpenses, currentPage]);

  const totalAmount = React.useMemo(
    () =>
      filteredExpenses.reduce(
        (sum, e) => roundCurrency(sum + e.amount),
        0
      ),
    [filteredExpenses]
  );

  function openAddDialog() {
    setEditingItem(null);
    setItemShop(activeShop !== "all" ? activeShop : settings.shops[0] || "Shop 1");
    form.reset({
      date: getTodayIST(),
      category: categories[0] ?? DEFAULT_EXPENSE_CATEGORIES[0],
      description: "",
      amount: 0,
      payment_method: "",
      notes: "",
    });
    setFormOpen(true);
  }

  function openEditDialog(item: Expense) {
    setEditingItem(item);
    setItemShop(item.shop || settings.shops[0] || "Shop 1");
    form.reset({
      date: item.date,
      category: item.category,
      description: item.description,
      amount: item.amount,
      payment_method: item.payment_method,
      notes: item.notes,
    });
    setFormOpen(true);
  }

  async function onSubmit(values: ExpenseFormValues) {
    const targetShop = itemShop || settings.shops[0] || "Shop 1";
    const safeValues = {
      ...values,
      amount: Number.isFinite(values.amount) ? values.amount : 0,
      shop: targetShop,
    };
    const validation = expenseSchema.safeParse(safeValues);
    if (!validation.success) {
      toast.error(validation.error.issues[0]?.message ?? "Invalid expense input");
      return;
    }

    const id = editingItem?.expense_id ?? null;
    const prevExpenses = expenses;
    const tempId = id ?? `temp-${crypto.randomUUID()}`;
    const nowIso = new Date().toISOString();

    const optimisticExpense: Expense = {
      expense_id: tempId,
      date: validation.data.date,
      category: validation.data.category,
      description: validation.data.description,
      amount: roundCurrency(validation.data.amount),
      payment_method: validation.data.payment_method ?? "",
      notes: validation.data.notes ?? "",
      shop: targetShop,
      created_at: editingItem?.created_at ?? nowIso,
      updated_at: nowIso,
      is_deleted: false,
    };

    const nextExpenses = id
      ? expenses.map((e) => (e.expense_id === id ? optimisticExpense : e))
      : [optimisticExpense, ...expenses];

    setExpenses(nextExpenses);
    setClientCache("/api/expenses", nextExpenses);
    setFormOpen(false);
    toast.success(id ? "Expense updated" : "Expense added");

    try {
      const res = await fetch(id ? `/api/expenses/${id}` : "/api/expenses", {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validation.data),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save expense");
      }

      setExpenses((curr) => {
        const updated = curr.map((e) =>
          e.expense_id === tempId ? json.data : e
        );
        setClientCache("/api/expenses", updated);
        return updated;
      });
      void fetchData();
    } catch (err) {
      setExpenses(prevExpenses);
      setClientCache("/api/expenses", prevExpenses);
      toast.error(err instanceof Error ? err.message : "Failed to save expense");
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const id = deleteTarget.expense_id;
    const prevExpenses = expenses;
    const nextExpenses = expenses.filter((e) => e.expense_id !== id);

    setExpenses(nextExpenses);
    setClientCache("/api/expenses", nextExpenses);
    setDeleteTarget(null);
    toast.success("Expense deleted");

    try {
      const res = await fetch(`/api/expenses/${id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete expense");
      }
      void fetchData();
    } catch (err) {
      setExpenses(prevExpenses);
      setClientCache("/api/expenses", prevExpenses);
      toast.error(err instanceof Error ? err.message : "Failed to delete");
    }
  }

  function clearFilters() {
    setSearch("");
    setCategoryFilter("all");
    setStartDate("");
    setEndDate("");
  }

  const hasFilters =
    Boolean(search) ||
    categoryFilter !== "all" ||
    Boolean(startDate) ||
    Boolean(endDate);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Expense Management
          </h2>
          <p className="text-xs text-[#64748B]">
            Track daily operating expenses across business categories.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={filteredExpenses.length === 0}
            onClick={() =>
              exportExpensesToExcel(
                filteredExpenses,
                "expenses-export.xlsx",
                activeSettings.business_name
              )
            }
          >
            <FileSpreadsheet className="h-4 w-4 text-[#16A34A]" />
            Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={filteredExpenses.length === 0}
            onClick={() =>
              exportExpensesToPDF(
                filteredExpenses,
                "expenses-export.pdf",
                {
                  businessName: activeSettings.business_name,
                  logoUrl: activeSettings.logo_url,
                  address: activeSettings.address,
                  phones: activeSettings.phones,
                }
              )
            }
          >
            <FileText className="h-4 w-4 text-[#EF4444]" />
            PDF
          </Button>
          <Button size="sm" onClick={openAddDialog}>
            <Plus className="h-4 w-4" />
            Add Expense
          </Button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Total Expenses</p>
          <p className="mt-1 text-xl font-bold text-[#F59E0B]">
            {formatINR(totalAmount)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">
            Matching Entries
          </p>
          <p className="mt-1 text-xl font-bold text-[#0F172A]">
            {formatNumber(filteredExpenses.length)}
          </p>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search description, category, or notes..."
              className="pl-9"
            />
          </div>

          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger>
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {categories.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            aria-label="Start date"
          />

          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="End date"
            />
            {hasFilters && (
              <Button
                variant="ghost"
                size="icon"
                onClick={clearFilters}
                title="Clear filters"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Table */}
      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchData} />
      ) : filteredExpenses.length === 0 ? (
        <EmptyState
          title="No expenses found"
          description={
            hasFilters
              ? "Try clearing your filters or adjusting the date range."
              : 'Click "Add Expense" to record your first business expense.'
          }
          action={
            hasFilters ? (
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear Filters
              </Button>
            ) : (
              <Button size="sm" onClick={openAddDialog}>
                <Plus className="h-4 w-4" />
                Add Expense
              </Button>
            )
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <button
                    type="button"
                    onClick={() =>
                      setSortDir((d) => (d === "desc" ? "asc" : "desc"))
                    }
                    className="inline-flex items-center gap-1 font-semibold hover:text-[#0F172A] cursor-pointer"
                  >
                    Date
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Shop</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Payment Method</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedExpenses.map((item) => (
                <TableRow key={item.expense_id}>
                  <TableCell className="whitespace-nowrap font-medium">
                    {formatDisplayDate(item.date)}
                  </TableCell>
                  <TableCell>
                    {item.category ? (
                      <Badge variant="expense">{item.category}</Badge>
                    ) : (
                      "-"
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Badge variant="secondary">{item.shop || "Shop 1"}</Badge>
                  </TableCell>
                  <TableCell className="font-medium text-[#0F172A]">
                    {item.description || "-"}
                  </TableCell>
                  <TableCell className="text-right font-semibold text-[#F59E0B] tabular-nums">
                    {formatINR(item.amount)}
                  </TableCell>
                  <TableCell className="text-[#475569]">
                    {item.payment_method || "-"}
                  </TableCell>
                  <TableCell className="max-w-[180px] truncate text-[#64748B]">
                    {item.notes || "-"}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditDialog(item)}
                        title="Edit Expense"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleteTarget(item)}
                        title="Delete Expense"
                        className="hover:bg-[#FEF2F2] hover:text-[#EF4444]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <DataPagination
            page={currentPage}
            totalPages={totalPages}
            totalItems={filteredExpenses.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </Card>
      )}

      {/* Add / Edit Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingItem ? "Edit Expense" : "Add Expense"}
            </DialogTitle>
            <DialogDescription>
              Record a business expense entry.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
              <div className="space-y-1.5">
                <Label>Shop</Label>
                <Select value={itemShop} onValueChange={setItemShop}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {settings.shops.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="exp-date">Expense Date</Label>
                <Input
                  id="exp-date"
                  type="date"
                  {...form.register("date")}
                />
              </div>

              <div className="col-span-2 space-y-1.5 sm:col-span-1">
                <Label>Category</Label>
                <Controller
                  control={form.control}
                  name="category"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {modalCategories.map((cat) => (
                          <SelectItem key={cat} value={cat}>
                            {cat}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exp-desc">Description</Label>
              <Input
                id="exp-desc"
                placeholder="e.g. Tempo freight charges"
                {...form.register("description")}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="exp-amount">Amount (₹)</Label>
                <Controller
                  control={form.control}
                  name="amount"
                  render={({ field }) => (
                    <CurrencyInput
                      id="exp-amount"
                      placeholder="0"
                      value={Number.isFinite(field.value) ? field.value : ""}
                      onValueChange={(num) => field.onChange(num)}
                    />
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Payment Method (Optional)</Label>
                <Controller
                  control={form.control}
                  name="payment_method"
                  render={({ field }) => (
                    <Select
                      value={field.value || "none"}
                      onValueChange={(v) =>
                        field.onChange(v === "none" ? "" : v)
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select method" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Unspecified</SelectItem>
                        {PAYMENT_METHODS.map((pm) => (
                          <SelectItem key={pm} value={pm}>
                            {pm}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exp-notes">Notes (Optional)</Label>
              <Input
                id="exp-notes"
                placeholder="Additional details..."
                {...form.register("notes")}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">
                {editingItem ? "Update Expense" : "Save Expense"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Expense"
        description={`Are you sure you want to delete "${deleteTarget?.description}" (${formatINR(deleteTarget?.amount ?? 0)})?`}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
