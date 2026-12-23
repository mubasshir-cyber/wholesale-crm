"use client";

import React from "react";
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
import { useAppSettings } from "@/components/layout/SettingsContext";
import { formatDisplayDate, getTodayIST } from "@/lib/date-utils";
import { formatINR, formatNumber, roundCurrency } from "@/lib/utils";
import {
  getClientCache,
  invalidateClientCache,
  setClientCache,
} from "@/lib/client-cache";
import {
  exportSavingsToExcel,
  exportSavingsToPDF,
} from "@/lib/exports/export-utils";
import { savingSchema } from "@/lib/validations/saving";
import type { Saving, SavingEntryType } from "@/types/saving";

const PAGE_SIZE = 10;

export default function SavingPage() {
  const { settings, activeSettings, activeShop } = useAppSettings();
  const [savings, setSavings] = React.useState<Saving[]>([]);
  const [itemShop, setItemShop] = React.useState("Shop 1");
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Filters
  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<"all" | SavingEntryType>(
    "all"
  );
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [sortDir, setSortDir] = React.useState<"desc" | "asc">("desc");
  const [page, setPage] = React.useState(1);

  // Form dialog
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<Saving | null>(null);
  const [date, setDate] = React.useState("");
  const [entryType, setEntryType] = React.useState<SavingEntryType>("deposit");
  const [accountName, setAccountName] = React.useState("");
  const [amount, setAmount] = React.useState<number>(0);
  const [notes, setNotes] = React.useState("");

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = React.useState<Saving | null>(null);

  const fetchData = React.useCallback(async () => {
    const cached = getClientCache<Saving[]>("/api/savings");
    if (cached) {
      setSavings(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await fetch("/api/savings");
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load savings");
      }
      const next = json.data ?? [];
      setSavings(next);
      setClientCache("/api/savings", next);
    } catch (err) {
      if (!cached) {
        setError(err instanceof Error ? err.message : "Failed to load savings");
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

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = savings.filter((item) => {
      if (activeShop !== "all" && (item.shop || "Shop 1") !== activeShop) {
        return false;
      }
      if (
        q &&
        !item.account_name.toLowerCase().includes(q) &&
        !item.notes.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (typeFilter !== "all" && item.entry_type !== typeFilter) return false;
      if (startDate && item.date < startDate) return false;
      if (endDate && item.date > endDate) return false;
      return true;
    });

    return list.sort((a, b) =>
      sortDir === "desc"
        ? b.date.localeCompare(a.date)
        : a.date.localeCompare(b.date)
    );
  }, [savings, activeShop, search, typeFilter, startDate, endDate, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = React.useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, currentPage]);

  const summary = React.useMemo(() => {
    let deposited = 0;
    let withdrawn = 0;
    for (const s of filtered) {
      if (s.entry_type === "deposit") {
        deposited = roundCurrency(deposited + s.amount);
      } else {
        withdrawn = roundCurrency(withdrawn + s.amount);
      }
    }
    return {
      deposited,
      withdrawn,
      net: roundCurrency(deposited - withdrawn),
    };
  }, [filtered]);

  function openAddDialog() {
    setEditingItem(null);
    setItemShop(activeShop !== "all" ? activeShop : settings.shops[0] || "Shop 1");
    setDate(getTodayIST());
    setEntryType("deposit");
    setAccountName("");
    setAmount(0);
    setNotes("");
    setFormOpen(true);
  }

  function openEditDialog(item: Saving) {
    setEditingItem(item);
    setItemShop(item.shop || settings.shops[0] || "Shop 1");
    setDate(item.date);
    setEntryType(item.entry_type);
    setAccountName(item.account_name);
    setAmount(item.amount);
    setNotes(item.notes);
    setFormOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const targetShop = itemShop || settings.shops[0] || "Shop 1";
    const validation = savingSchema.safeParse({
      date,
      entry_type: entryType,
      account_name: accountName,
      amount,
      notes,
      shop: targetShop,
    });
    if (!validation.success) {
      toast.error(validation.error.issues[0]?.message ?? "Invalid saving input");
      return;
    }

    const id = editingItem?.saving_id ?? null;
    const prevSavings = savings;
    const tempId = id ?? `temp-${crypto.randomUUID()}`;
    const nowIso = new Date().toISOString();

    const optimistic: Saving = {
      saving_id: tempId,
      date: validation.data.date,
      entry_type: validation.data.entry_type,
      account_name: validation.data.account_name,
      amount: roundCurrency(validation.data.amount),
      notes: validation.data.notes ?? "",
      shop: targetShop,
      created_at: editingItem?.created_at ?? nowIso,
      updated_at: nowIso,
      is_deleted: false,
    };

    const nextSavings = id
      ? savings.map((s) => (s.saving_id === id ? optimistic : s))
      : [optimistic, ...savings];

    setSavings(nextSavings);
    setClientCache("/api/savings", nextSavings);
    setFormOpen(false);
    toast.success(id ? "Saving updated" : "Saving added");

    try {
      const res = await fetch(id ? `/api/savings/${id}` : "/api/savings", {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validation.data),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save");
      }

      setSavings((curr) => {
        const updated = curr.map((s) =>
          s.saving_id === tempId ? json.data : s
        );
        setClientCache("/api/savings", updated);
        return updated;
      });
      void fetchData();
    } catch (err) {
      setSavings(prevSavings);
      setClientCache("/api/savings", prevSavings);
      toast.error(err instanceof Error ? err.message : "Failed to save");
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const id = deleteTarget.saving_id;
    const prevSavings = savings;
    const nextSavings = savings.filter((s) => s.saving_id !== id);

    setSavings(nextSavings);
    setClientCache("/api/savings", nextSavings);
    setDeleteTarget(null);
    toast.success("Saving deleted");

    try {
      const res = await fetch(`/api/savings/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete");
      }
      void fetchData();
    } catch (err) {
      setSavings(prevSavings);
      setClientCache("/api/savings", prevSavings);
      toast.error(err instanceof Error ? err.message : "Failed to delete");
    }
  }

  function clearFilters() {
    setSearch("");
    setTypeFilter("all");
    setStartDate("");
    setEndDate("");
  }

  const hasFilters =
    Boolean(search) ||
    typeFilter !== "all" ||
    Boolean(startDate) ||
    Boolean(endDate);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Bank Saving Management
          </h2>
          <p className="text-xs text-[#64748B]">
            Track daily cash invested into your bank or savings from sales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={filtered.length === 0}
            onClick={() =>
              exportSavingsToExcel(
                filtered,
                "savings-export.xlsx",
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
            disabled={filtered.length === 0}
            onClick={() =>
              exportSavingsToPDF(
                filtered,
                "savings-export.pdf",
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
            Add Saving
          </Button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Total Deposited</p>
          <p className="mt-1 text-lg sm:text-xl font-bold text-[#16A34A] tabular-nums">
            {formatINR(summary.deposited)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Total Withdrawn</p>
          <p className="mt-1 text-lg sm:text-xl font-bold text-[#EF4444] tabular-nums">
            {formatINR(summary.withdrawn)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Net Bank Saving</p>
          <p className="mt-1 text-lg sm:text-xl font-bold text-[#2563EB] tabular-nums">
            {formatINR(summary.net)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Matching Entries</p>
          <p className="mt-1 text-lg sm:text-xl font-bold text-[#0F172A] tabular-nums">
            {formatNumber(filtered.length)}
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
              placeholder="Search bank/account or notes..."
              className="pl-9"
            />
          </div>

          <Select
            value={typeFilter}
            onValueChange={(v) => setTypeFilter(v as "all" | SavingEntryType)}
          >
            <SelectTrigger>
              <SelectValue placeholder="All Types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Entries</SelectItem>
              <SelectItem value="deposit">Deposit (+)</SelectItem>
              <SelectItem value="withdrawal">Withdrawal (-)</SelectItem>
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
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No saving entries found"
          description={
            hasFilters
              ? "Try clearing your filters or adjusting the date range."
              : 'Click "Add Saving" to record daily bank deposits or withdrawals.'
          }
          action={
            hasFilters ? (
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear Filters
              </Button>
            ) : (
              <Button size="sm" onClick={openAddDialog}>
                <Plus className="h-4 w-4" />
                Add Saving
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
                <TableHead>Type</TableHead>
                <TableHead>Shop</TableHead>
                <TableHead>Bank / Account</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.map((item) => (
                <TableRow key={item.saving_id}>
                  <TableCell className="whitespace-nowrap font-medium">
                    {formatDisplayDate(item.date)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        item.entry_type === "deposit" ? "sales" : "destructive"
                      }
                    >
                      {item.entry_type === "deposit"
                        ? "Deposit (+)"
                        : "Withdrawal (-)"}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Badge variant="secondary">{item.shop || "Shop 1"}</Badge>
                  </TableCell>
                  <TableCell className="font-medium text-[#0F172A]">
                    {item.account_name || "Bank Saving"}
                  </TableCell>
                  <TableCell
                    className={`text-right font-semibold tabular-nums ${item.entry_type === "deposit"
                        ? "text-[#16A34A]"
                        : "text-[#EF4444]"
                      }`}
                  >
                    {formatINR(item.amount)}
                  </TableCell>
                  <TableCell className="max-w-[200px] truncate text-[#64748B]">
                    {item.notes || "-"}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditDialog(item)}
                        title="Edit Saving"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleteTarget(item)}
                        title="Delete Saving"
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
            totalItems={filtered.length}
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
              {editingItem ? "Edit Saving" : "Add Saving"}
            </DialogTitle>
            <DialogDescription>
              Record money deposited into or withdrawn from your bank savings.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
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
                <Label htmlFor="sav-date">Date</Label>
                <Input
                  id="sav-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Type</Label>
                <Select
                  value={entryType}
                  onValueChange={(v) => setEntryType(v as SavingEntryType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="deposit">Deposit (+)</SelectItem>
                    <SelectItem value="withdrawal">Withdrawal (-)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="sav-account">Bank / Account (Optional)</Label>
                <Input
                  id="sav-account"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="e.g. HDFC Bank, Piggy Bank"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sav-amount">Amount (₹)</Label>
                <CurrencyInput
                  id="sav-amount"
                  placeholder="0"
                  value={amount}
                  onValueChange={(num) => setAmount(num)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sav-notes">Notes (Optional)</Label>
              <Input
                id="sav-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any notes..."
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
                {editingItem ? "Update Saving" : "Save Entry"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Saving"
        description={`Are you sure you want to delete this ${deleteTarget?.entry_type} of ${formatINR(deleteTarget?.amount ?? 0)}?`}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
