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
  Wallet,
  PiggyBank,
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
  isDateInRange,
  type DatePreset,
} from "@/lib/date-utils";
import { formatINR, formatNumber, roundCurrency } from "@/lib/utils";
import { getClientCache, setClientCache } from "@/lib/client-cache";
import { useAppSettings } from "@/components/layout/SettingsContext";
import { buildDashboardData } from "@/lib/calculations/analytics";
import type { Purchase } from "@/types/purchase";
import type { Sale } from "@/types/sale";
import type { Expense } from "@/types/expense";
import type { Saving } from "@/types/saving";

export default function DashboardPage() {
  const { activeShop } = useAppSettings();
  const [preset, setPreset] = React.useState<DatePreset>("this_month");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");

  const [purchases, setPurchases] = React.useState<Purchase[]>([]);
  const [sales, setSales] = React.useState<Sale[]>([]);
  const [expenses, setExpenses] = React.useState<Expense[]>([]);
  const [savings, setSavings] = React.useState<Saving[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const fetchRawData = React.useCallback(async () => {
    const cachedP = getClientCache<Purchase[]>("/api/purchases");
    const cachedS = getClientCache<Sale[]>("/api/sales");
    const cachedE = getClientCache<Expense[]>("/api/expenses");
    const cachedSav = getClientCache<Saving[]>("/api/savings");
    const hasCoreCached = Boolean(cachedP || cachedS || cachedE || cachedSav);

    if (cachedP) setPurchases(cachedP);
    if (cachedS) setSales(cachedS);
    if (cachedE) setExpenses(cachedE);
    if (cachedSav) setSavings(cachedSav);
    if (hasCoreCached) {
      setLoading(false);
    }

    setError(null);
    try {
      const res = await fetch("/api/bootstrap");
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || "Failed to load dashboard");
      }

      const d = json.data;
      const nextP: Purchase[] = d.purchases ?? [];
      const nextS: Sale[] = d.sales ?? [];
      const nextE: Expense[] = d.expenses ?? [];
      const nextSav: Saving[] = d.savings ?? [];

      setPurchases(nextP);
      setSales(nextS);
      setExpenses(nextE);
      setSavings(nextSav);
      setClientCache("/api/purchases", nextP);
      setClientCache("/api/sales", nextS);
      setClientCache("/api/expenses", nextE);
      setClientCache("/api/savings", nextSav);
      if (Array.isArray(d.customers)) setClientCache("/api/parties?type=customer", d.customers);
      if (Array.isArray(d.buyers)) setClientCache("/api/parties?type=buyer", d.buyers);
      if (Array.isArray(d.products)) setClientCache("/api/products", d.products);
    } catch (err) {
      if (!hasCoreCached) {
        setError(err instanceof Error ? err.message : "Failed to load dashboard");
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
      void fetchRawData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchRawData]);

  const matchesShop = React.useCallback(
    (shop?: string) => activeShop === "all" || (shop || "Shop 1") === activeShop,
    [activeShop]
  );

  const data = React.useMemo(() => {
    if (!startDate || !endDate) return null;
    return buildDashboardData({
      allPurchases: purchases.filter((p) => matchesShop(p.shop)),
      allSales: sales.filter((s) => matchesShop(s.shop)),
      allExpenses: expenses.filter((e) => matchesShop(e.shop)),
      startDate,
      endDate,
    });
  }, [purchases, sales, expenses, startDate, endDate, matchesShop]);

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

  const netSavings = React.useMemo(() => {
    if (!startDate || !endDate) return 0;
    return savings
      .filter((s) => matchesShop(s.shop) && isDateInRange(s.date, startDate, endDate))
      .reduce(
        (sum, s) =>
          s.entry_type === "deposit"
            ? roundCurrency(sum + s.amount)
            : roundCurrency(sum - s.amount),
        0
      );
  }, [savings, startDate, endDate, matchesShop]);

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      {/* Header & Date Filter */}
      <div className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Business Overview{activeShop !== "all" ? ` - ${activeShop}` : " (All Shops)"}
          </h2>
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
        <ErrorState message={error} onRetry={() => void fetchRawData()} />
      ) : !data || !summary ? (
        <EmptyState />
      ) : (
        <>
          {/* Top Summary Cards */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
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
                className={`mt-2 text-lg sm:text-2xl font-bold tabular-nums whitespace-nowrap ${summary.tradingDifference >= 0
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
                className={`mt-2 text-lg sm:text-2xl font-bold tabular-nums whitespace-nowrap ${summary.balancePcs >= 0 ? "text-[#0F172A]" : "text-[#EF4444]"
                  }`}
              >
                {formatNumber(summary.balancePcs)} PCS
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Purchase PCS − Sales PCS
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#64748B]">
                  Profit / Loss
                </p>
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-lg ${summary.cashStyleSurplus >= 0
                      ? "bg-[#F0FDF4] text-[#16A34A]"
                      : "bg-[#FEF2F2] text-[#EF4444]"
                    }`}
                >
                  <Wallet className="h-4 w-4" />
                </div>
              </div>
              <p
                className={`mt-2 text-lg sm:text-2xl font-bold tabular-nums whitespace-nowrap ${summary.cashStyleSurplus >= 0
                    ? "text-[#16A34A]"
                    : "text-[#EF4444]"
                  }`}
              >
                {formatINR(summary.cashStyleSurplus)}
              </p>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-[#64748B]">
                <Badge
                  variant={
                    summary.cashStyleSurplus >= 0 ? "sales" : "destructive"
                  }
                  className="px-1.5 py-0 text-[10px]"
                >
                  {summary.cashStyleSurplus >= 0 ? "Profit" : "Loss"}
                </Badge>
                <span className="truncate">Sales − (Buy + Exp)</span>
              </div>
              {summary.balancePcs > 0 && (
                <p
                  className={`mt-1 text-[11px] font-medium tabular-nums truncate ${
                    summary.cashStyleSurplus < 0
                      ? "text-[#EF4444]"
                      : "text-[#64748B]"
                  }`}
                  title={
                    summary.cashStyleSurplus < 0
                      ? `Sell remaining ${formatNumber(summary.balancePcs)} PCS at ${formatINR(
                          roundCurrency(
                            Math.abs(summary.cashStyleSurplus) /
                              summary.balancePcs
                          )
                        )}/PCS to cover Purchases + Expenses`
                      : `Profit / Balance PCS (${formatNumber(summary.balancePcs)} PCS)`
                  }
                >
                  {summary.cashStyleSurplus < 0
                    ? `Break-even: ${formatINR(
                        roundCurrency(
                          Math.abs(summary.cashStyleSurplus) / summary.balancePcs
                        )
                      )} / PCS`
                    : `Avg / Bal PCS: ${formatINR(
                        roundCurrency(
                          summary.cashStyleSurplus / summary.balancePcs
                        )
                      )} / PCS`}
                </p>
              )}
            </Card>

            <Card className="col-span-2 p-4 sm:col-span-1 sm:p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#64748B]">
                  Bank Saving
                </p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                  <PiggyBank className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-lg sm:text-2xl font-bold text-[#2563EB] tabular-nums whitespace-nowrap">
                {formatINR(netSavings)}
              </p>
              <p className="mt-1 text-xs text-[#64748B] truncate">
                Profit / Loss After Saving: {formatINR(roundCurrency(summary.cashStyleSurplus - netSavings))}
              </p>
            </Card>
          </div>

          {/* Sales & Purchase Analytics */}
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
                      : "-"}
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
