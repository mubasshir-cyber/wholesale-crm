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
import { formatINR, formatNumber } from "@/lib/utils";
import type { Purchase } from "@/types/purchase";
import type { Sale } from "@/types/sale";

type PcsTxType = "purchase" | "sale";

interface PcsTransaction {
  id: string;
  type: PcsTxType;
  date: string;
  createdAt: string;
  productName: string;
  rate: number;
  pcsChange: number; // + for purchase, - for sale
  runningBalance: number;
  amount: number;
  notes: string;
}

const PAGE_SIZE = 15;

export default function PcsTransactionsPage() {
  const [rows, setRows] = React.useState<PcsTransaction[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [typeFilter, setTypeFilter] = React.useState<"all" | PcsTxType>("all");
  const [search, setSearch] = React.useState("");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [sortDir, setSortDir] = React.useState<"desc" | "asc">("desc");
  const [page, setPage] = React.useState(1);

  const fetchPcsData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pRes, sRes] = await Promise.all([
        fetch("/api/purchases"),
        fetch("/api/sales"),
      ]);
      const [pJson, sJson] = await Promise.all([pRes.json(), sRes.json()]);

      if (!pRes.ok || !pJson.success) {
        throw new Error(pJson.error || "Failed to load purchases");
      }
      if (!sRes.ok || !sJson.success) {
        throw new Error(sJson.error || "Failed to load sales");
      }

      const raw: Omit<PcsTransaction, "runningBalance">[] = [
        ...(pJson.data as Purchase[]).map((p) => ({
          id: `purchase-${p.purchase_id}`,
          type: "purchase" as const,
          date: p.date,
          createdAt: p.created_at,
          productName: p.product_name || "—",
          rate: p.purchase_rate,
          pcsChange: p.pcs,
          amount: p.total_amount,
          notes: p.notes,
        })),
        ...(sJson.data as Sale[]).map((s) => ({
          id: `sale-${s.sale_id}`,
          type: "sale" as const,
          date: s.date,
          createdAt: s.created_at,
          productName: s.product_name || "—",
          rate: s.sale_rate,
          pcsChange: -s.pcs,
          amount: s.total_amount,
          notes: s.notes,
        })),
      ];

      // Compute chronological running balance
      raw.sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.createdAt.localeCompare(b.createdAt);
      });

      let balance = 0;
      const withBalance: PcsTransaction[] = raw.map((item) => {
        balance += item.pcsChange;
        return { ...item, runningBalance: balance };
      });

      setRows(withBalance);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load PCS transactions"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void fetchPcsData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchPcsData]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows.filter((item) => {
      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (
        q &&
        !item.productName.toLowerCase().includes(q) &&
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
  }, [rows, typeFilter, search, startDate, endDate, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = React.useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, currentPage]);

  const summary = React.useMemo(() => {
    let purchased = 0;
    let sold = 0;
    for (const r of rows) {
      if (r.type === "purchase") purchased += r.pcsChange;
      else sold += Math.abs(r.pcsChange);
    }
    return {
      purchased,
      sold,
      balance: purchased - sold,
    };
  }, [rows]);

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
          PCS Transactions
        </h2>
        <p className="text-xs text-[#64748B]">
          Track every piece (PCS) purchased and sold with a running PCS balance.
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">
            Total Purchased PCS
          </p>
          <p className="mt-1 text-xl font-bold text-[#2563EB] tabular-nums">
            +{formatNumber(summary.purchased)} PCS
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Total Sold PCS</p>
          <p className="mt-1 text-xl font-bold text-[#16A34A] tabular-nums">
            -{formatNumber(summary.sold)} PCS
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">
            Current Balance PCS
          </p>
          <p
            className={`mt-1 text-xl font-bold tabular-nums ${
              summary.balance >= 0 ? "text-[#0F172A]" : "text-[#EF4444]"
            }`}
          >
            {formatNumber(summary.balance)} PCS
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">
            Matching Entries
          </p>
          <p className="mt-1 text-xl font-bold text-[#0F172A] tabular-nums">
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
              placeholder="Search by product name or notes..."
              className="pl-9"
            />
          </div>

          <Select
            value={typeFilter}
            onValueChange={(v) => setTypeFilter(v as "all" | PcsTxType)}
          >
            <SelectTrigger>
              <SelectValue placeholder="All Movements" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Movements</SelectItem>
              <SelectItem value="purchase">Purchases (+PCS)</SelectItem>
              <SelectItem value="sale">Sales (-PCS)</SelectItem>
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
        <ErrorState message={error} onRetry={fetchPcsData} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No PCS transactions found"
          description={
            hasFilters
              ? "Try clearing your filters or adjusting the date range."
              : "Add a purchase or sale entry to track PCS movements."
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
                    <Badge variant={tx.type === "sale" ? "sales" : "default"}>
                      {tx.type === "purchase" ? "Buy (+)" : "Sell (-)"}
                    </Badge>
                    <p className="truncate text-sm font-semibold text-[#0F172A]">
                      {tx.productName}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-sm font-bold tabular-nums ${
                      tx.pcsChange >= 0 ? "text-[#2563EB]" : "text-[#16A34A]"
                    }`}
                  >
                    {tx.pcsChange >= 0
                      ? `+${formatNumber(tx.pcsChange)}`
                      : formatNumber(tx.pcsChange)}{" "}
                    PCS
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[#64748B]">
                  <span>
                    {formatDisplayDate(tx.date)} · {formatINR(tx.amount)}
                  </span>
                  <span className="font-semibold text-[#0F172A] tabular-nums">
                    Bal: {formatNumber(tx.runningBalance)} PCS
                  </span>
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
                <TableHead>Product Name</TableHead>
                <TableHead className="text-right">Rate</TableHead>
                <TableHead className="text-right">PCS Change</TableHead>
                <TableHead className="text-right">Running Balance</TableHead>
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
                    <Badge variant={tx.type === "sale" ? "sales" : "default"}>
                      {tx.type === "purchase" ? "Purchase (+)" : "Sale (-)"}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-medium text-[#0F172A]">
                    {tx.productName}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatINR(tx.rate)}
                  </TableCell>
                  <TableCell
                    className={`text-right font-semibold tabular-nums ${
                      tx.pcsChange >= 0 ? "text-[#2563EB]" : "text-[#16A34A]"
                    }`}
                  >
                    {tx.pcsChange >= 0
                      ? `+${formatNumber(tx.pcsChange)}`
                      : formatNumber(tx.pcsChange)}{" "}
                    PCS
                  </TableCell>
                  <TableCell className="text-right font-semibold text-[#0F172A] tabular-nums">
                    {formatNumber(tx.runningBalance)} PCS
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatINR(tx.amount)}
                  </TableCell>
                  <TableCell className="max-w-[180px] truncate text-[#64748B]">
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
