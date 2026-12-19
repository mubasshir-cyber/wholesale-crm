"use client";

import React from "react";
import { Search, ArrowUpDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
import { DataPagination } from "@/components/tables/DataPagination";
import { formatDisplayDate } from "@/lib/date-utils";
import { formatINR, formatNumber, roundCurrency } from "@/lib/utils";
import type { Purchase } from "@/types/purchase";
import type { Sale } from "@/types/sale";
import type { Expense } from "@/types/expense";

type TxType = "purchase" | "sale" | "expense";

interface UnifiedTransaction {
  id: string;
  type: TxType;
  date: string;
  createdAt: string;
  title: string;
  detail: string;
  pcs: number | null;
  amount: number;
  notes: string;
}

const PAGE_SIZE = 15;

export default function TransactionsPage() {
  const [items, setItems] = React.useState<UnifiedTransaction[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [typeFilter, setTypeFilter] = React.useState<"all" | TxType>("all");
  const [search, setSearch] = React.useState("");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [sortDir, setSortDir] = React.useState<"desc" | "asc">("desc");
  const [page, setPage] = React.useState(1);

  const fetchAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pRes, sRes, eRes] = await Promise.all([
        fetch("/api/purchases"),
        fetch("/api/sales"),
        fetch("/api/expenses"),
      ]);

      const [pJson, sJson, eJson] = await Promise.all([
        pRes.json(),
        sRes.json(),
        eRes.json(),
      ]);

      if (!pRes.ok || !pJson.success) {
        throw new Error(pJson.error || "Failed to load purchases");
      }
      if (!sRes.ok || !sJson.success) {
        throw new Error(sJson.error || "Failed to load sales");
      }
      if (!eRes.ok || !eJson.success) {
        throw new Error(eJson.error || "Failed to load expenses");
      }

      const purchases: UnifiedTransaction[] = (pJson.data as Purchase[]).map(
        (p) => ({
          id: `purchase-${p.purchase_id}`,
          type: "purchase",
          date: p.date,
          createdAt: p.created_at,
          title: p.product_name || "Purchase Entry",
          detail: `Rate: ${formatINR(p.purchase_rate)}`,
          pcs: p.pcs,
          amount: p.total_amount,
          notes: p.notes,
        })
      );

      const sales: UnifiedTransaction[] = (sJson.data as Sale[]).map((s) => ({
        id: `sale-${s.sale_id}`,
        type: "sale",
        date: s.date,
        createdAt: s.created_at,
        title: s.product_name || "Sale Entry",
        detail: `Rate: ${formatINR(s.sale_rate)}`,
        pcs: s.pcs,
        amount: s.total_amount,
        notes: s.notes,
      }));

      const expenses: UnifiedTransaction[] = (eJson.data as Expense[]).map(
        (e) => ({
          id: `expense-${e.expense_id}`,
          type: "expense",
          date: e.date,
          createdAt: e.created_at,
          title: e.description || e.category || "Expense Entry",
          detail: e.category || "Expense",
          pcs: null,
          amount: e.amount,
          notes: e.notes,
        })
      );

      setItems([...purchases, ...sales, ...expenses]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load transactions"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void fetchAll();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchAll]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((item) => {
      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.detail.toLowerCase().includes(q) &&
        !item.notes.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (startDate && item.date < startDate) return false;
      if (endDate && item.date > endDate) return false;
      return true;
    });

    return list.sort((a, b) => {
      if (a.date !== b.date) {
        return sortDir === "desc"
          ? b.date.localeCompare(a.date)
          : a.date.localeCompare(b.date);
      }
      return sortDir === "desc"
        ? b.createdAt.localeCompare(a.createdAt)
        : a.createdAt.localeCompare(b.createdAt);
    });
  }, [items, typeFilter, search, startDate, endDate, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = React.useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, currentPage]);

  const totals = React.useMemo(() => {
    const acc = filtered.reduce(
      (sum, item) => {
        if (item.type === "sale") {
          sum.sales = roundCurrency(sum.sales + item.amount);
          sum.salePcs += item.pcs ?? 0;
        }
        if (item.type === "purchase") {
          sum.purchases = roundCurrency(sum.purchases + item.amount);
          sum.purchasePcs += item.pcs ?? 0;
        }
        if (item.type === "expense") {
          sum.expenses = roundCurrency(sum.expenses + item.amount);
        }
        return sum;
      },
      { sales: 0, purchases: 0, expenses: 0, purchasePcs: 0, salePcs: 0 }
    );
    return {
      ...acc,
      balancePcs: acc.purchasePcs - acc.salePcs,
    };
  }, [filtered]);

  const hasFilters =
    typeFilter !== "all" ||
    Boolean(search) ||
    Boolean(startDate) ||
    Boolean(endDate);

  function clearFilters() {
    setTypeFilter("all");
    setSearch("");
    setStartDate("");
    setEndDate("");
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">
          All Transactions
        </h2>
        <p className="text-xs text-[#64748B]">
          Combined ledger of all Purchases, Sales, and Expenses.
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Sales</p>
          <p className="mt-1 text-xl font-bold text-[#16A34A] tabular-nums">
            {formatINR(totals.sales)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Purchases</p>
          <p className="mt-1 text-xl font-bold text-[#2563EB] tabular-nums">
            {formatINR(totals.purchases)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Expenses</p>
          <p className="mt-1 text-xl font-bold text-[#F59E0B] tabular-nums">
            {formatINR(totals.expenses)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Balance PCS</p>
          <p
            className={`mt-1 text-xl font-bold tabular-nums ${
              totals.balancePcs >= 0 ? "text-[#0F172A]" : "text-[#EF4444]"
            }`}
          >
            {formatNumber(totals.balancePcs)} PCS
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
              placeholder="Search product, description, category, or notes..."
              className="pl-9"
            />
          </div>

          <Select
            value={typeFilter}
            onValueChange={(v) => setTypeFilter(v as "all" | TxType)}
          >
            <SelectTrigger>
              <SelectValue placeholder="All Types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="purchase">Purchases</SelectItem>
              <SelectItem value="sale">Sales</SelectItem>
              <SelectItem value="expense">Expenses</SelectItem>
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
        <ErrorState message={error} onRetry={fetchAll} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No transactions found"
          description={
            hasFilters
              ? "Try clearing your filters or adjusting the date range."
              : "Add a purchase, sale, or expense to see it here."
          }
          action={
            hasFilters ? (
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear Filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          {/* Mobile Card List */}
          <div className="divide-y divide-[#E2E8F0] md:hidden">
            {paginated.map((tx) => (
              <div key={tx.id} className="p-4 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Badge
                      variant={
                        tx.type === "sale"
                          ? "sales"
                          : tx.type === "expense"
                            ? "expense"
                            : "default"
                      }
                    >
                      {tx.type === "sale"
                        ? "Sale"
                        : tx.type === "purchase"
                          ? "Purchase"
                          : "Expense"}
                    </Badge>
                    <p className="truncate text-sm font-semibold text-[#0F172A]">
                      {tx.title}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-sm font-bold tabular-nums ${
                      tx.type === "sale"
                        ? "text-[#16A34A]"
                        : tx.type === "expense"
                          ? "text-[#F59E0B]"
                          : "text-[#2563EB]"
                    }`}
                  >
                    {formatINR(tx.amount)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[#64748B]">
                  <span>
                    {formatDisplayDate(tx.date)} · {tx.detail}
                  </span>
                  {tx.pcs !== null && (
                    <span className="font-medium text-[#0F172A]">
                      {formatNumber(tx.pcs)} PCS
                    </span>
                  )}
                </div>
              </div>
            ))}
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
                <TableHead>Type</TableHead>
                <TableHead>Item / Description</TableHead>
                <TableHead>Rate / Category</TableHead>
                <TableHead className="text-right">PCS</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Notes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.map((tx) => (
                <TableRow key={tx.id}>
                  <TableCell className="whitespace-nowrap font-medium">
                    {formatDisplayDate(tx.date)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        tx.type === "sale"
                          ? "sales"
                          : tx.type === "expense"
                            ? "expense"
                            : "default"
                      }
                    >
                      {tx.type === "sale"
                        ? "Sale"
                        : tx.type === "purchase"
                          ? "Purchase"
                          : "Expense"}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-medium text-[#0F172A]">
                    {tx.title}
                  </TableCell>
                  <TableCell className="text-[#475569]">{tx.detail}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {tx.pcs !== null ? (
                      <Badge variant="secondary">
                        {formatNumber(tx.pcs)} PCS
                      </Badge>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell
                    className={`text-right font-semibold tabular-nums ${
                      tx.type === "sale"
                        ? "text-[#16A34A]"
                        : tx.type === "expense"
                          ? "text-[#F59E0B]"
                          : "text-[#2563EB]"
                    }`}
                  >
                    {formatINR(tx.amount)}
                  </TableCell>
                  <TableCell className="max-w-[200px] truncate text-[#64748B]">
                    {tx.notes || "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>

          <DataPagination
            page={currentPage}
            totalPages={totalPages}
            totalItems={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </Card>
      )}
    </div>
  );
}
