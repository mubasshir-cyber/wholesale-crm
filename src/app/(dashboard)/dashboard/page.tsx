"use client";

import React from "react";
import Link from "next/link";
import {
  TrendingUp,
  ShoppingCart,
  Receipt,
  Scale,
  PackageCheck,
  PackagePlus,
  Boxes,
  Info,
  ArrowRight,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/state-blocks";
import { DateRangeFilter } from "@/components/dashboard/DateRangeFilter";
import {
  ExpenseAnalyticsChart,
  SalesPurchaseAnalyticsChart,
} from "@/components/charts/DashboardCharts";
import {
  formatDisplayDate,
  getDateRangeForPreset,
  type DatePreset,
} from "@/lib/date-utils";
import { formatINR, formatNumber } from "@/lib/utils";
import type { DashboardData } from "@/types/dashboard";

export default function DashboardPage() {
  const [preset, setPreset] = React.useState<DatePreset>("this_month");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");

  const [data, setData] = React.useState<DashboardData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const fetchDashboard = React.useCallback(async (s?: string, e?: string) => {
    const start = s ?? startDate;
    const end = e ?? endDate;
    if (!start || !end) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ startDate: start, endDate: end });
      const res = await fetch(`/api/dashboard?${params.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load dashboard");
      }
      setData(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      if (!startDate || !endDate) {
        const initial = getDateRangeForPreset("this_month");
        setStartDate(initial.startDate);
        setEndDate(initial.endDate);
        void fetchDashboard(initial.startDate, initial.endDate);
      } else {
        void fetchDashboard();
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchDashboard, startDate, endDate]);

  function handlePresetChange(next: DatePreset) {
    setPreset(next);
    if (next !== "custom") {
      const range = getDateRangeForPreset(next);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    }
  }

  function handleCustomRangeChange(s: string, e: string) {
    setPreset("custom");
    setStartDate(s);
    setEndDate(e);
  }

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      {/* Header & Date Filter */}
      <div className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Business Overview
          </h2>
          <p className="text-xs text-[#64748B]">
            Real-time wholesale performance metrics calculated from Google Sheets.
          </p>
        </div>

        <DateRangeFilter
          preset={preset}
          startDate={startDate}
          endDate={endDate}
          onPresetChange={handlePresetChange}
          onCustomRangeChange={handleCustomRangeChange}
        />
      </div>

      {loading ? (
        <div className="space-y-5">
          <LoadingState rows={3} />
          <LoadingState rows={4} />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void fetchDashboard()} />
      ) : !data || !summary ? (
        <EmptyState />
      ) : (
        <>
          {/* Top Summary Cards */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#64748B]">Total Sales</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F0FDF4] text-[#16A34A]">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-lg sm:text-2xl font-bold text-[#16A34A] tabular-nums whitespace-nowrap">
                {formatINR(summary.totalSales)}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Avg rate: {formatINR(summary.averageSaleRate)} / PCS
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#64748B]">Total Purchases</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                  <ShoppingCart className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-lg sm:text-2xl font-bold text-[#2563EB] tabular-nums whitespace-nowrap">
                {formatINR(summary.totalPurchases)}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Avg rate: {formatINR(summary.averagePurchaseRate)} / PCS
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#64748B]">Total Expenses</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FFFBEB] text-[#F59E0B]">
                  <Receipt className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-lg sm:text-2xl font-bold text-[#F59E0B] tabular-nums whitespace-nowrap">
                {formatINR(summary.totalExpenses)}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Operating &amp; overhead costs
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#64748B]">
                  Trading Difference
                </p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F1F5F9] text-[#0F172A]">
                  <Scale className="h-4 w-4" />
                </div>
              </div>
              <p
                className={`mt-2 text-lg sm:text-2xl font-bold tabular-nums whitespace-nowrap ${
                  summary.tradingDifference >= 0
                    ? "text-[#16A34A]"
                    : "text-[#EF4444]"
                }`}
              >
                {formatINR(summary.tradingDifference)}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Total Sales − Total Purchases
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#64748B]">
                  Total Sales PCS
                </p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F0FDF4] text-[#16A34A]">
                  <PackageCheck className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-lg sm:text-2xl font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                {formatNumber(summary.totalSalesPcs)} PCS
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Units sold in period
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#64748B]">
                  Total Purchase PCS
                </p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                  <PackagePlus className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-lg sm:text-2xl font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                {formatNumber(summary.totalPurchasePcs)} PCS
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Units purchased in period
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#64748B]">
                  Balance PCS
                </p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F1F5F9] text-[#0F172A]">
                  <Boxes className="h-4 w-4" />
                </div>
              </div>
              <p
                className={`mt-2 text-lg sm:text-2xl font-bold tabular-nums whitespace-nowrap ${
                  summary.balancePcs >= 0 ? "text-[#0F172A]" : "text-[#EF4444]"
                }`}
              >
                {formatNumber(summary.balancePcs)} PCS
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Purchase PCS − Sales PCS
              </p>
            </Card>
          </div>

          {/* Section A: Financial Summary */}
          <Card>
            <CardHeader>
              <CardTitle>Financial Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <p className="text-xs text-[#64748B]">Sales Amount</p>
                  <p className="mt-1 text-base font-semibold text-[#16A34A] tabular-nums">
                    {formatINR(summary.totalSales)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <p className="text-xs text-[#64748B]">Purchase Amount</p>
                  <p className="mt-1 text-base font-semibold text-[#2563EB] tabular-nums">
                    {formatINR(summary.totalPurchases)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <p className="text-xs text-[#64748B]">Expense Amount</p>
                  <p className="mt-1 text-base font-semibold text-[#F59E0B] tabular-nums">
                    {formatINR(summary.totalExpenses)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <p className="text-xs text-[#64748B]">Trading Difference</p>
                  <p
                    className={`mt-1 text-base font-semibold tabular-nums ${
                      summary.tradingDifference >= 0
                        ? "text-[#16A34A]"
                        : "text-[#EF4444]"
                    }`}
                  >
                    {formatINR(summary.tradingDifference)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <p className="text-xs text-[#64748B]">Cash-style Surplus</p>
                  <p
                    className={`mt-1 text-base font-semibold tabular-nums ${
                      summary.cashStyleSurplus >= 0
                        ? "text-[#0F172A]"
                        : "text-[#EF4444]"
                    }`}
                  >
                    {formatINR(summary.cashStyleSurplus)}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#64748B]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                <span>
                  Trading Difference (Sales − Purchases) and Cash-style Surplus
                  (Sales − Purchases − Expenses) reflect period cash-flow
                  totals and are not inventory-costed net profit.
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Section B: Sales & Purchase Analytics */}
          <SalesPurchaseAnalyticsChart
            dailySeries={data.dailySeries}
            weeklySeries={data.weeklySeries}
            monthlySeries={data.monthlySeries}
            yearlySeries={data.yearlySeries}
          />

          {/* Section C: Expense Analytics */}
          <ExpenseAnalyticsChart
            dailySeries={data.dailySeries}
            expenseByCategory={data.expenseByCategory}
            totalExpenses={summary.totalExpenses}
          />

          {/* Section D: Transaction Overview */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Transaction Overview
              </h3>
              <div className="flex items-center gap-3 text-xs text-[#64748B]">
                <span>
                  Total Transactions:{" "}
                  <strong className="text-[#0F172A]">
                    {formatNumber(summary.transactionCount)}
                  </strong>
                </span>
                <span>
                  Latest Date:{" "}
                  <strong className="text-[#0F172A]">
                    {summary.latestTransactionDate
                      ? formatDisplayDate(summary.latestTransactionDate)
                      : "—"}
                  </strong>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {/* Recent Purchases */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm">Recent Purchases</CardTitle>
                  <Link
                    href="/purchases"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
                  >
                    View all <ArrowRight className="h-3 w-3" />
                  </Link>
                </CardHeader>
                <CardContent>
                  {data.recentPurchases.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#64748B]">
                      No purchases in this period.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E2E8F0]">
                      {data.recentPurchases.map((p) => (
                        <div
                          key={p.purchase_id}
                          className="flex items-center justify-between py-2.5 text-xs"
                        >
                          <div className="min-w-0 pr-2">
                            <p className="truncate font-medium text-[#0F172A]">
                              {p.product_name}
                            </p>
                            <p className="text-[#64748B]">
                              {formatDisplayDate(p.date)} · {p.pcs} PCS
                            </p>
                          </div>
                          <span className="shrink-0 font-semibold text-[#2563EB] tabular-nums">
                            {formatINR(p.total_amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Recent Sales */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm">Recent Sales</CardTitle>
                  <Link
                    href="/sales"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
                  >
                    View all <ArrowRight className="h-3 w-3" />
                  </Link>
                </CardHeader>
                <CardContent>
                  {data.recentSales.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#64748B]">
                      No sales in this period.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E2E8F0]">
                      {data.recentSales.map((s) => (
                        <div
                          key={s.sale_id}
                          className="flex items-center justify-between py-2.5 text-xs"
                        >
                          <div className="min-w-0 pr-2">
                            <p className="truncate font-medium text-[#0F172A]">
                              {s.product_name}
                            </p>
                            <p className="text-[#64748B]">
                              {formatDisplayDate(s.date)} · {s.pcs} PCS
                            </p>
                          </div>
                          <span className="shrink-0 font-semibold text-[#16A34A] tabular-nums">
                            {formatINR(s.total_amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Recent Expenses */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm">Recent Expenses</CardTitle>
                  <Link
                    href="/expenses"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
                  >
                    View all <ArrowRight className="h-3 w-3" />
                  </Link>
                </CardHeader>
                <CardContent>
                  {data.recentExpenses.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#64748B]">
                      No expenses in this period.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E2E8F0]">
                      {data.recentExpenses.map((e) => (
                        <div
                          key={e.expense_id}
                          className="flex items-center justify-between py-2.5 text-xs"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate font-medium text-[#0F172A]">
                                {e.description}
                              </p>
                              <Badge variant="expense" className="text-[10px] px-1.5 py-0">
                                {e.category}
                              </Badge>
                            </div>
                            <p className="text-[#64748B]">
                              {formatDisplayDate(e.date)}
                            </p>
                          </div>
                          <span className="shrink-0 font-semibold text-[#F59E0B] tabular-nums">
                            {formatINR(e.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
