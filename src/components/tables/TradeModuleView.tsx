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
import { ProductAutocomplete } from "@/components/forms/ProductAutocomplete";
import { DeleteConfirmDialog } from "@/components/forms/DeleteConfirmDialog";
import { DataPagination } from "@/components/tables/DataPagination";
import { formatDisplayDate, getTodayIST } from "@/lib/date-utils";
import { useAppSettings } from "@/components/layout/SettingsContext";
import { formatINR, formatNumber, roundCurrency } from "@/lib/utils";
import {
  exportPurchasesToExcel,
  exportPurchasesToPDF,
  exportSalesToExcel,
  exportSalesToPDF,
} from "@/lib/exports/export-utils";
import { purchaseSchema } from "@/lib/validations/purchase";
import { saleSchema } from "@/lib/validations/sale";
import type { Purchase } from "@/types/purchase";
import type { Sale } from "@/types/sale";

type TradeMode = "purchase" | "sale";

interface TradeFormValues {
  date: string;
  product_name: string;
  rate: number;
  pcs: number;
  notes?: string;
}

const PAGE_SIZE = 10;

export function TradeModuleView({ mode }: { mode: TradeMode }) {
  const { settings } = useAppSettings();
  const isPurchase = mode === "purchase";
  const endpoint = isPurchase ? "/api/purchases" : "/api/sales";
  const singular = isPurchase ? "Purchase" : "Sale";
  const plural = isPurchase ? "Purchases" : "Sales";

  const [records, setRecords] = React.useState<(Purchase | Sale)[]>([]);
  const [totalPurchasedPcs, setTotalPurchasedPcs] = React.useState<number>(0);
  const [suggestions, setSuggestions] = React.useState<string[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Filters & sorting
  const [search, setSearch] = React.useState("");
  const [productFilter, setProductFilter] = React.useState("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [sortDir, setSortDir] = React.useState<"desc" | "asc">("desc");
  const [page, setPage] = React.useState(1);

  // Dialog states
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<Purchase | Sale | null>(
    null
  );
  const [saving, setSaving] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<
    Purchase | Sale | null
  >(null);
  const [deleting, setDeleting] = React.useState(false);

  const form = useForm<TradeFormValues>({
    defaultValues: {
      date: "",
      product_name: "",
      rate: 0,
      pcs: 1,
      notes: "",
    },
  });

  const watchRate = form.watch("rate");
  const watchPcs = form.watch("pcs");
  const liveTotal = roundCurrency(
    (Number(watchRate) || 0) * (Number(watchPcs) || 0)
  );

  const fetchData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [listRes, prodRes, purchasesRes] = await Promise.all([
        fetch(endpoint),
        fetch("/api/products"),
        isPurchase ? Promise.resolve(null) : fetch("/api/purchases"),
      ]);

      const listJson = await listRes.json();
      if (!listRes.ok || !listJson.success) {
        throw new Error(listJson.error || `Failed to load ${plural.toLowerCase()}`);
      }
      setRecords(listJson.data ?? []);

      if (purchasesRes && purchasesRes.ok) {
        const purJson = await purchasesRes.json();
        if (purJson.success && Array.isArray(purJson.data)) {
          const sumPcs = (purJson.data as Purchase[]).reduce(
            (sum, p) => sum + (Number(p.pcs) || 0),
            0
          );
          setTotalPurchasedPcs(sumPcs);
        }
      }

      if (prodRes.ok) {
        const prodJson = await prodRes.json();
        if (prodJson.success && Array.isArray(prodJson.data)) {
          setSuggestions(prodJson.data);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data");
    } finally {
      setLoading(false);
    }
  }, [endpoint, isPurchase, plural]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void fetchData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchData]);

  const uniqueProducts = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const r of records) {
      const key = r.product_name.toLowerCase();
      if (!map.has(key)) map.set(key, r.product_name);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [records]);

  const filteredRecords = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = records.filter((item) => {
      if (q && !item.product_name.toLowerCase().includes(q)) return false;
      if (
        productFilter !== "all" &&
        item.product_name.toLowerCase() !== productFilter.toLowerCase()
      ) {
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
  }, [records, search, productFilter, startDate, endDate, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedRecords = React.useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredRecords.slice(start, start + PAGE_SIZE);
  }, [filteredRecords, currentPage]);

  const filteredTotals = React.useMemo(() => {
    return filteredRecords.reduce(
      (acc, r) => ({
        amount: roundCurrency(acc.amount + r.total_amount),
        pcs: acc.pcs + r.pcs,
      }),
      { amount: 0, pcs: 0 }
    );
  }, [filteredRecords]);

  const totalAllSoldPcs = React.useMemo(
    () =>
      isPurchase
        ? 0
        : records.reduce((sum, r) => sum + (Number(r.pcs) || 0), 0),
    [isPurchase, records]
  );

  const availableBalancePcs = React.useMemo(() => {
    if (isPurchase) return 0;
    return totalPurchasedPcs - totalAllSoldPcs;
  }, [isPurchase, totalPurchasedPcs, totalAllSoldPcs]);

  const modalAvailableBalancePcs = React.useMemo(() => {
    if (isPurchase) return 0;
    const editingPcs = editingItem ? Number(editingItem.pcs) || 0 : 0;
    return totalPurchasedPcs - (totalAllSoldPcs - editingPcs);
  }, [isPurchase, totalPurchasedPcs, totalAllSoldPcs, editingItem]);

  function openAddDialog() {
    setEditingItem(null);
    form.reset({
      date: getTodayIST(),
      product_name: "",
      rate: 0,
      pcs: 1,
      notes: "",
    });
    setFormOpen(true);
  }

  function openEditDialog(item: Purchase | Sale) {
    setEditingItem(item);
    const rate = isPurchase
      ? (item as Purchase).purchase_rate
      : (item as Sale).sale_rate;
    form.reset({
      date: item.date,
      product_name: item.product_name,
      rate,
      pcs: item.pcs,
      notes: item.notes,
    });
    setFormOpen(true);
  }

  async function onSubmit(values: TradeFormValues) {
    const safeRate = Number.isFinite(values.rate) ? values.rate : 0;
    const safePcs = Number.isFinite(values.pcs) ? values.pcs : 0;
    const payload = isPurchase
      ? {
          date: values.date,
          product_name: values.product_name ?? "",
          purchase_rate: safeRate,
          pcs: safePcs,
          notes: values.notes ?? "",
        }
      : {
          date: values.date,
          product_name: values.product_name ?? "",
          sale_rate: safeRate,
          pcs: safePcs,
          notes: values.notes ?? "",
        };

    const schema = isPurchase ? purchaseSchema : saleSchema;
    const validation = schema.safeParse(payload);
    if (!validation.success) {
      toast.error(validation.error.issues[0]?.message ?? "Invalid form input");
      return;
    }

    if (!isPurchase && safePcs > modalAvailableBalancePcs) {
      toast.error(
        `Sale quantity (${safePcs} PCS) cannot exceed available balance (${Math.max(
          0,
          modalAvailableBalancePcs
        )} PCS).`
      );
      return;
    }

    setSaving(true);
    try {
      const id = editingItem
        ? isPurchase
          ? (editingItem as Purchase).purchase_id
          : (editingItem as Sale).sale_id
        : null;

      const res = await fetch(id ? `${endpoint}/${id}` : endpoint, {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validation.data),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Failed to save ${singular.toLowerCase()}`);
      }

      toast.success(
        id ? `${singular} updated successfully` : `${singular} added successfully`
      );
      setFormOpen(false);
      await fetchData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save record");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const id = isPurchase
      ? (deleteTarget as Purchase).purchase_id
      : (deleteTarget as Sale).sale_id;

    setDeleting(true);
    try {
      const res = await fetch(`${endpoint}/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Failed to delete ${singular.toLowerCase()}`);
      }
      toast.success(`${singular} deleted`);
      setDeleteTarget(null);
      await fetchData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete");
    } finally {
      setDeleting(false);
    }
  }

  function clearFilters() {
    setSearch("");
    setProductFilter("all");
    setStartDate("");
    setEndDate("");
  }

  const hasFilters =
    Boolean(search) ||
    productFilter !== "all" ||
    Boolean(startDate) ||
    Boolean(endDate);

  return (
    <div className="space-y-5">
      {/* Top Action & Summary Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#0F172A]">
            {plural} Management
          </h2>
          <p className="text-xs text-[#64748B]">
            Record and manage daily {plural.toLowerCase()} stored in Google Sheets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={filteredRecords.length === 0}
            onClick={() =>
              isPurchase
                ? exportPurchasesToExcel(
                    filteredRecords as Purchase[],
                    "purchases-export.xlsx",
                    settings.business_name
                  )
                : exportSalesToExcel(
                    filteredRecords as Sale[],
                    "sales-export.xlsx",
                    settings.business_name
                  )
            }
          >
            <FileSpreadsheet className="h-4 w-4 text-[#16A34A]" />
            Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={filteredRecords.length === 0}
            onClick={() =>
              isPurchase
                ? exportPurchasesToPDF(
                    filteredRecords as Purchase[],
                    "purchases-export.pdf",
                    settings.business_name
                  )
                : exportSalesToPDF(
                    filteredRecords as Sale[],
                    "sales-export.pdf",
                    settings.business_name
                  )
            }
          >
            <FileText className="h-4 w-4 text-[#EF4444]" />
            PDF
          </Button>
          <Button size="sm" onClick={openAddDialog}>
            <Plus className="h-4 w-4" />
            Add {singular}
          </Button>
        </div>
      </div>

      {/* Summary Strip */}
      <div
        className={`grid grid-cols-2 gap-3 ${
          isPurchase ? "sm:grid-cols-3" : "lg:grid-cols-4"
        }`}
      >
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">
            Total {plural} Amount
          </p>
          <p
            className={`mt-1 text-xl font-bold ${
              isPurchase ? "text-[#2563EB]" : "text-[#16A34A]"
            }`}
          >
            {formatINR(filteredTotals.amount)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">
            Total {isPurchase ? "Purchased" : "Sold"} PCS
          </p>
          <p className="mt-1 text-xl font-bold text-[#0F172A]">
            {formatNumber(filteredTotals.pcs)} PCS
          </p>
        </Card>
        {!isPurchase && (
          <Card className="p-4">
            <p className="text-xs font-medium text-[#64748B]">
              Available Balance PCS
            </p>
            <p
              className={`mt-1 text-xl font-bold ${
                availableBalancePcs >= 0 ? "text-[#0F172A]" : "text-[#EF4444]"
              }`}
            >
              {formatNumber(availableBalancePcs)} PCS
            </p>
          </Card>
        )}
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">
            Matching Entries
          </p>
          <p className="mt-1 text-xl font-bold text-[#0F172A]">
            {formatNumber(filteredRecords.length)}
          </p>
        </Card>
      </div>

      {/* Filters Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by product name..."
              className="pl-9"
            />
          </div>

          <Select value={productFilter} onValueChange={setProductFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Filter by product" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Products</SelectItem>
              {uniqueProducts.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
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

      {/* Data Table */}
      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchData} />
      ) : filteredRecords.length === 0 ? (
        <EmptyState
          title={`No ${plural.toLowerCase()} found`}
          description={
            hasFilters
              ? "Try clearing your filters or adjusting the date range."
              : `Click "Add ${singular}" to record your first ${singular.toLowerCase()} entry.`
          }
          action={
            hasFilters ? (
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear Filters
              </Button>
            ) : (
              <Button size="sm" onClick={openAddDialog}>
                <Plus className="h-4 w-4" />
                Add {singular}
              </Button>
            )
          }
        />
      ) : (
        <Card className="overflow-hidden">
          {/* Mobile Card List */}
          <div className="divide-y divide-[#E2E8F0] md:hidden">
            {paginatedRecords.map((item) => {
              const id = isPurchase
                ? (item as Purchase).purchase_id
                : (item as Sale).sale_id;
              const rate = isPurchase
                ? (item as Purchase).purchase_rate
                : (item as Sale).sale_rate;

              return (
                <div key={id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#0F172A]">
                        {item.product_name || "—"}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {formatDisplayDate(item.date)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-sm font-bold tabular-nums ${
                        isPurchase ? "text-[#2563EB]" : "text-[#16A34A]"
                      }`}
                    >
                      {formatINR(item.total_amount)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-[#475569]">
                    <span>
                      Rate: {formatINR(rate)} × {formatNumber(item.pcs)} PCS
                    </span>
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditDialog(item)}
                        title={`Edit ${singular}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleteTarget(item)}
                        title={`Delete ${singular}`}
                        className="hover:bg-[#FEF2F2] hover:text-[#EF4444]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  {item.notes && (
                    <p className="text-xs text-[#64748B] truncate">
                      {item.notes}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block">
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
                <TableHead>Product Name</TableHead>
                <TableHead className="text-right">
                  {isPurchase ? "Purchase Rate" : "Sale Rate"}
                </TableHead>
                <TableHead className="text-right">Qty (PCS)</TableHead>
                <TableHead className="text-right">Total Amount</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedRecords.map((item) => {
                const id = isPurchase
                  ? (item as Purchase).purchase_id
                  : (item as Sale).sale_id;
                const rate = isPurchase
                  ? (item as Purchase).purchase_rate
                  : (item as Sale).sale_rate;

                return (
                  <TableRow key={id}>
                    <TableCell className="whitespace-nowrap font-medium">
                      {formatDisplayDate(item.date)}
                    </TableCell>
                    <TableCell className="font-medium text-[#0F172A]">
                      {item.product_name || "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(rate)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <Badge variant="secondary">
                        {formatNumber(item.pcs)} PCS
                      </Badge>
                    </TableCell>
                    <TableCell
                      className={`text-right font-semibold tabular-nums ${
                        isPurchase ? "text-[#2563EB]" : "text-[#16A34A]"
                      }`}
                    >
                      {formatINR(item.total_amount)}
                    </TableCell>
                    <TableCell className="max-w-[200px] truncate text-[#64748B]">
                      {item.notes || "—"}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEditDialog(item)}
                          title={`Edit ${singular}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteTarget(item)}
                          title={`Delete ${singular}`}
                          className="hover:bg-[#FEF2F2] hover:text-[#EF4444]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          </div>

          <DataPagination
            page={currentPage}
            totalPages={totalPages}
            totalItems={filteredRecords.length}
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
              {editingItem ? `Edit ${singular}` : `Add ${singular}`}
            </DialogTitle>
            <DialogDescription>
              {isPurchase
                ? "Enter purchase details. Total amount is calculated automatically."
                : "Enter sale details. Total amount is calculated automatically."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="trade-date">{singular} Date</Label>
                <Input
                  id="trade-date"
                  type="date"
                  {...form.register("date")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trade-product">Product Name</Label>
                <Controller
                  control={form.control}
                  name="product_name"
                  render={({ field }) => (
                    <ProductAutocomplete
                      id="trade-product"
                      value={field.value}
                      onChange={field.onChange}
                      suggestions={suggestions}
                    />
                  )}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="trade-rate">
                  {isPurchase ? "Purchase Rate (₹)" : "Sale Rate (₹)"}
                </Label>
                <Input
                  id="trade-rate"
                  type="number"
                  step="0.01"
                  min="0"
                  {...form.register("rate", { valueAsNumber: true })}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="trade-pcs">Quantity (PCS)</Label>
                  {!isPurchase && (
                    <span className="text-[11px] font-medium text-[#64748B]">
                      Balance: {formatNumber(Math.max(0, modalAvailableBalancePcs))} PCS
                    </span>
                  )}
                </div>
                <Input
                  id="trade-pcs"
                  type="number"
                  step="1"
                  min="0"
                  max={!isPurchase ? Math.max(0, modalAvailableBalancePcs) : undefined}
                  {...form.register("pcs", { valueAsNumber: true })}
                />
              </div>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 flex items-center justify-between">
              <span className="text-xs font-medium text-[#64748B]">
                Calculated Total Amount
              </span>
              <span className="text-base font-bold text-[#0F172A] tabular-nums">
                {formatINR(liveTotal)}
              </span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="trade-notes">Notes (Optional)</Label>
              <Input
                id="trade-notes"
                placeholder="Any additional details..."
                {...form.register("notes")}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving
                  ? "Saving..."
                  : editingItem
                    ? `Update ${singular}`
                    : `Save ${singular}`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <DeleteConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete ${singular}`}
        description={`Are you sure you want to delete "${deleteTarget?.product_name}" (${formatDisplayDate(deleteTarget?.date ?? "")})?`}
        loading={deleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
