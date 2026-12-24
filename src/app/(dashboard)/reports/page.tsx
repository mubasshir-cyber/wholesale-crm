"use client";

import React from "react";
import {
  FileSpreadsheet,
  FileText,
  Printer,
  Calendar,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import {
  formatDisplayDate,
  getDateRangeForPreset,
  getHeaderDateIST,
  isDateInRange,
  type DatePreset,
} from "@/lib/date-utils";
import { useAppSettings } from "@/components/layout/SettingsContext";
import { cn, formatINR, formatNumber } from "@/lib/utils";
import { getClientCache, setClientCache } from "@/lib/client-cache";
import { buildReportData } from "@/lib/calculations/analytics";
import {
  exportFullReportToExcel,
  exportFullReportToPDF,
} from "@/lib/exports/export-utils";
import type { Purchase } from "@/types/purchase";
import type { Sale } from "@/types/sale";
import type { Expense } from "@/types/expense";

const REPORT_FILTERS: { id: DatePreset; label: string }[] = [
  { id: "today", label: "Daily" },
  { id: "this_week", label: "Weekly" },
  { id: "this_month", label: "Monthly" },
  { id: "this_year", label: "Yearly" },
  { id: "custom", label: "Custom" },
];

export default function ReportsPage() {
  const { activeSettings, activeShop } = useAppSettings();
  const [preset, setPreset] = React.useState<DatePreset>("this_month");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [generatedDate, setGeneratedDate] = React.useState("");

  const [allPurchases, setAllPurchases] = React.useState<Purchase[]>([]);
  const [allSales, setAllSales] = React.useState<Sale[]>([]);
  const [allExpenses, setAllExpenses] = React.useState<Expense[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const fetchRawReportData = React.useCallback(async () => {
    const cachedP = getClientCache<Purchase[]>("/api/purchases");
    const cachedS = getClientCache<Sale[]>("/api/sales");
    const cachedE = getClientCache<Expense[]>("/api/expenses");
    const hasAllCached = Boolean(cachedP && cachedS && cachedE);

    if (hasAllCached) {
      setAllPurchases(cachedP!);
      setAllSales(cachedS!);
      setAllExpenses(cachedE!);
      setLoading(false);
    }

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

      const nextP = pJson.data ?? [];
      const nextS = sJson.data ?? [];
      const nextE = eJson.data ?? [];
      setAllPurchases(nextP);
      setAllSales(nextS);
      setAllExpenses(nextE);
      setClientCache("/api/purchases", nextP);
      setClientCache("/api/sales", nextS);
      setClientCache("/api/expenses", nextE);
    } catch (err) {
      if (!hasAllCached) {
        setError(err instanceof Error ? err.message : "Failed to load report");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      const initial = getDateRangeForPreset("this_month");
      setStartDate((prev) => prev || initial.startDate);
      setEndDate((prev) => prev || initial.endDate);
      setGeneratedDate(getHeaderDateIST());
      void fetchRawReportData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchRawReportData]);

  const report = React.useMemo(() => {
    if (!startDate || !endDate) return null;
    const matchShop = (s?: string) =>
      activeShop === "all" || (s || "Shop 1") === activeShop;
    return buildReportData({
      purchases: allPurchases.filter(
        (p) => matchShop(p.shop) && isDateInRange(p.date, startDate, endDate)
      ),
      sales: allSales.filter(
        (s) => matchShop(s.shop) && isDateInRange(s.date, startDate, endDate)
      ),
      expenses: allExpenses.filter(
        (e) => matchShop(e.shop) && isDateInRange(e.date, startDate, endDate)
      ),
    });
  }, [allPurchases, allSales, allExpenses, startDate, endDate, activeShop]);

  function handlePresetChange(next: DatePreset) {
    setPreset(next);
    if (next !== "custom") {
      const r = getDateRangeForPreset(next);
      setStartDate(r.startDate);
      setEndDate(r.endDate);
    }
  }

  const shopSuffix = activeShop === "all" ? "All Shops" : activeShop;
  const periodLabel =
    `${startDate === endDate ? startDate : `${startDate} to ${endDate}`} (${shopSuffix})`;

  return (
    <div className="space-y-6">
      {/* Print-Only Branded Header */}
      <div className="print-only hidden items-center justify-between border-b-2 border-[#0F172A] pb-3">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={activeSettings.logo_url || "/logo.svg"}
            alt={activeSettings.business_name}
            className="h-10 w-10 rounded-lg object-cover"
          />
          <div>
            <p className="text-base font-bold text-[#0F172A]">
              {activeSettings.business_name}
            </p>
            <p className="text-xs text-[#64748B]">
              Business Report • Period: {periodLabel}
            </p>
          </div>
        </div>
        <div className="text-right text-xs text-[#64748B]">
          {generatedDate && <p>Generated: {generatedDate} IST</p>}
          <p>Currency: INR (₹)</p>
        </div>
      </div>

      {/* Header & Actions */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Business Reports
          </h2>
          <p className="text-xs text-[#64748B]">
            Detailed purchase, sales, expense, and daily summary reports.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!report}
            onClick={() =>
              report &&
              exportFullReportToExcel(
                report,
                periodLabel,
                "wholesale-crm-report.xlsx",
                activeSettings.business_name
              )
            }
          >
            <FileSpreadsheet className="h-4 w-4 text-[#16A34A]" />
            Download Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!report}
            onClick={() =>
              report &&
              exportFullReportToPDF(
                report,
                periodLabel,
                "wholesale-crm-report.pdf",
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
            Download PDF
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!report}
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4" />
            Print Report
          </Button>
        </div>
      </div>

      {/* Period Selector */}
      <div className="no-print flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white p-1">
          {REPORT_FILTERS.map((f) => (
            <Button
              key={f.id}
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => handlePresetChange(f.id)}
              className={cn(
                "h-7 shrink-0 whitespace-nowrap px-3 text-xs font-medium",
                preset === f.id
                  ? "bg-[#2563EB] text-white hover:bg-[#1D4ED8] hover:text-white"
                  : "text-[#64748B] hover:text-[#0F172A]"
              )}
            >
              {f.label}
            </Button>
          ))}
        </div>

        {preset === "custom" ? (
          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-8 w-36 text-xs"
            />
            <span className="text-xs text-[#64748B]">to</span>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-8 w-36 text-xs"
            />
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
            <Calendar className="h-3.5 w-3.5" />
            <span>Period: {periodLabel}</span>
          </div>
        )}
      </div>

      {loading ? (
        <LoadingState rows={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void fetchRawReportData()} />
      ) : !report ? (
        <EmptyState />
      ) : (
        <>
          {/* Report Summary */}
          <Card>
            <CardHeader>
              <CardTitle>Report Summary ({periodLabel})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="text-xs text-[#64748B]">Total Sales</p>
                  <p className="mt-1 text-base font-bold text-[#16A34A] tabular-nums">
                    {formatINR(report.summary.totalSales)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="text-xs text-[#64748B]">Total Purchases</p>
                  <p className="mt-1 text-base font-bold text-[#2563EB] tabular-nums">
                    {formatINR(report.summary.totalPurchases)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="text-xs text-[#64748B]">Total Expenses</p>
                  <p className="mt-1 text-base font-bold text-[#F59E0B] tabular-nums">
                    {formatINR(report.summary.totalExpenses)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="text-xs text-[#64748B]">Trading Difference</p>
                  <p
                    className={`mt-1 text-base font-bold tabular-nums ${report.summary.tradingDifference >= 0
                        ? "text-[#16A34A]"
                        : "text-[#EF4444]"
                      }`}
                  >
                    {formatINR(report.summary.tradingDifference)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="text-xs text-[#64748B]">Cash-style Surplus</p>
                  <p
                    className={`mt-1 text-base font-bold tabular-nums ${report.summary.cashStyleSurplus >= 0
                        ? "text-[#0F172A]"
                        : "text-[#EF4444]"
                      }`}
                  >
                    {formatINR(report.summary.cashStyleSurplus)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[#E2E8F0] p-3">
                  <p className="text-xs text-[#64748B]">Total Sold PCS</p>
                  <p className="mt-1 text-sm font-semibold text-[#0F172A] tabular-nums">
                    {formatNumber(report.summary.totalSalesPcs)} PCS
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] p-3">
                  <p className="text-xs text-[#64748B]">Total Purchased PCS</p>
                  <p className="mt-1 text-sm font-semibold text-[#0F172A] tabular-nums">
                    {formatNumber(report.summary.totalPurchasePcs)} PCS
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] p-3">
                  <p className="text-xs text-[#64748B]">Average Sale Rate</p>
                  <p className="mt-1 text-sm font-semibold text-[#0F172A] tabular-nums">
                    {formatINR(report.summary.averageSaleRate)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] p-3">
                  <p className="text-xs text-[#64748B]">Average Purchase Rate</p>
                  <p className="mt-1 text-sm font-semibold text-[#0F172A] tabular-nums">
                    {formatINR(report.summary.averagePurchaseRate)}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#64748B]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                <span>
                  Trading Difference and Cash-style Surplus are cash-flow
                  totals for the selected period, not inventory-costed net
                  profit.
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Detailed Report Tabs */}
          <Tabs defaultValue="daily" className="min-w-0">
            <TabsList className="no-print max-w-full overflow-x-auto justify-start">
              <TabsTrigger value="daily">
                Daily Summary ({report.dailySummary.length})
              </TabsTrigger>
              <TabsTrigger value="purchases">
                Purchase Report ({report.purchases.length})
              </TabsTrigger>
              <TabsTrigger value="sales">
                Sales Report ({report.sales.length})
              </TabsTrigger>
              <TabsTrigger value="expenses">
                Expense Report ({report.expenses.length})
              </TabsTrigger>
            </TabsList>

            {/* D. Daily Summary */}
            <TabsContent value="daily">
              <Card className="overflow-hidden">
                {report.dailySummary.length === 0 ? (
                  <div className="p-6">
                    <EmptyState title="No transactions in this period" />
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Sales</TableHead>
                        <TableHead className="text-right">Purchases</TableHead>
                        <TableHead className="text-right">Expenses</TableHead>
                        <TableHead className="text-right">Trading Diff</TableHead>
                        <TableHead className="text-right">Cash Surplus</TableHead>
                        <TableHead className="text-right">Sales PCS</TableHead>
                        <TableHead className="text-right">Purchase PCS</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.dailySummary.map((d) => (
                        <TableRow key={d.date}>
                          <TableCell className="whitespace-nowrap font-medium">
                            {formatDisplayDate(d.date)}
                          </TableCell>
                          <TableCell className="text-right text-[#16A34A] tabular-nums">
                            {formatINR(d.sales)}
                          </TableCell>
                          <TableCell className="text-right text-[#2563EB] tabular-nums">
                            {formatINR(d.purchases)}
                          </TableCell>
                          <TableCell className="text-right text-[#F59E0B] tabular-nums">
                            {formatINR(d.expenses)}
                          </TableCell>
                          <TableCell
                            className={`text-right font-medium tabular-nums ${d.tradingDifference >= 0
                                ? "text-[#16A34A]"
                                : "text-[#EF4444]"
                              }`}
                          >
                            {formatINR(d.tradingDifference)}
                          </TableCell>
                          <TableCell
                            className={`text-right font-semibold tabular-nums ${d.cashStyleSurplus >= 0
                                ? "text-[#0F172A]"
                                : "text-[#EF4444]"
                              }`}
                          >
                            {formatINR(d.cashStyleSurplus)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatNumber(d.salesPcs)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatNumber(d.purchasePcs)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </TabsContent>

            {/* A. Purchase Report */}
            <TabsContent value="purchases">
              <Card className="overflow-hidden">
                {report.purchases.length === 0 ? (
                  <div className="p-6">
                    <EmptyState title="No purchases in this period" />
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Product</TableHead>
                        <TableHead>Buyer</TableHead>
                        <TableHead className="text-right">Purchase Rate</TableHead>
                        <TableHead className="text-right">PCS</TableHead>
                        <TableHead className="text-right">Total Amount</TableHead>
                        <TableHead className="text-right">Paid</TableHead>
                        <TableHead className="text-right">Balance</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.purchases.map((p) => (
                        <TableRow key={p.purchase_id}>
                          <TableCell className="whitespace-nowrap">
                            {formatDisplayDate(p.date)}
                          </TableCell>
                          <TableCell className="font-medium">
                            {p.product_name || "-"}
                          </TableCell>
                          <TableCell className="text-[#475569]">
                            {p.buyer_name || "-"}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatINR(p.purchase_rate)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatNumber(p.pcs)}
                          </TableCell>
                          <TableCell className="text-right font-semibold text-[#2563EB] tabular-nums">
                            {formatINR(p.total_amount)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-[#475569]">
                            {formatINR(p.paid_amount)}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums text-[#EF4444]">
                            {formatINR(p.balance_amount)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </TabsContent>

            {/* B. Sales Report */}
            <TabsContent value="sales">
              <Card className="overflow-hidden">
                {report.sales.length === 0 ? (
                  <div className="p-6">
                    <EmptyState title="No sales in this period" />
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Product</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead className="text-right">Sale Rate</TableHead>
                        <TableHead className="text-right">PCS</TableHead>
                        <TableHead className="text-right">Total Amount</TableHead>
                        <TableHead className="text-right">Paid</TableHead>
                        <TableHead className="text-right">Balance</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.sales.map((s) => (
                        <TableRow key={s.sale_id}>
                          <TableCell className="whitespace-nowrap">
                            {formatDisplayDate(s.date)}
                          </TableCell>
                          <TableCell className="font-medium">
                            {s.product_name || "-"}
                          </TableCell>
                          <TableCell className="text-[#475569]">
                            {s.customer_name || "-"}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatINR(s.sale_rate)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatNumber(s.pcs)}
                          </TableCell>
                          <TableCell className="text-right font-semibold text-[#16A34A] tabular-nums">
                            {formatINR(s.total_amount)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-[#475569]">
                            {formatINR(s.paid_amount)}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums text-[#EF4444]">
                            {formatINR(s.balance_amount)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </TabsContent>

            {/* C. Expense Report */}
            <TabsContent value="expenses">
              <Card className="overflow-hidden">
                {report.expenses.length === 0 ? (
                  <div className="p-6">
                    <EmptyState title="No expenses in this period" />
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.expenses.map((e) => (
                        <TableRow key={e.expense_id}>
                          <TableCell className="whitespace-nowrap">
                            {formatDisplayDate(e.date)}
                          </TableCell>
                          <TableCell>
                            <Badge variant="expense">{e.category}</Badge>
                          </TableCell>
                          <TableCell className="font-medium">
                            {e.description}
                          </TableCell>
                          <TableCell className="text-right font-semibold text-[#F59E0B] tabular-nums">
                            {formatINR(e.amount)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </TabsContent>
          </Tabs>

          {/* Print-Only Branded Footer */}
          <div className="print-only hidden items-center justify-between border-t border-[#E2E8F0] pt-3 text-[10px] text-[#64748B]">
            <span>{activeSettings.business_name} - Confidential Business Statement</span>
            <span>Generated via Wholesale CRM</span>
          </div>
        </>
      )}
    </div>
  );
}
