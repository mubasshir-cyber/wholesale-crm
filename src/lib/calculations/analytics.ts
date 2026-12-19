import { format, parseISO, startOfWeek, isValid } from "date-fns";
import { roundCurrency } from "@/lib/utils";
import { isDateInRange } from "@/lib/date-utils";
import type { Purchase } from "@/types/purchase";
import type { Sale } from "@/types/sale";
import type { Expense } from "@/types/expense";
import type {
  DailySeriesPoint,
  DashboardData,
  ExpenseCategoryBreakdown,
  FinancialSummary,
  PeriodSeriesPoint,
  ReportData,
} from "@/types/dashboard";

export function calculateFinancialSummary(
  purchases: Purchase[],
  sales: Sale[],
  expenses: Expense[]
): FinancialSummary {
  const totalSales = roundCurrency(
    sales.reduce((sum, s) => sum + s.total_amount, 0)
  );
  const totalPurchases = roundCurrency(
    purchases.reduce((sum, p) => sum + p.total_amount, 0)
  );
  const totalExpenses = roundCurrency(
    expenses.reduce((sum, e) => sum + e.amount, 0)
  );

  const tradingDifference = roundCurrency(totalSales - totalPurchases);
  const cashStyleSurplus = roundCurrency(
    totalSales - totalPurchases - totalExpenses
  );

  const totalSalesPcs = sales.reduce((sum, s) => sum + s.pcs, 0);
  const totalPurchasePcs = purchases.reduce((sum, p) => sum + p.pcs, 0);
  const balancePcs = totalPurchasePcs - totalSalesPcs;

  const averageSaleRate =
    totalSalesPcs > 0 ? roundCurrency(totalSales / totalSalesPcs) : 0;
  const averagePurchaseRate =
    totalPurchasePcs > 0 ? roundCurrency(totalPurchases / totalPurchasePcs) : 0;

  const allDates = [
    ...purchases.map((p) => p.date),
    ...sales.map((s) => s.date),
    ...expenses.map((e) => e.date),
  ].filter(Boolean);

  const latestTransactionDate =
    allDates.length > 0 ? allDates.sort((a, b) => b.localeCompare(a))[0] : null;

  return {
    totalSales,
    totalPurchases,
    totalExpenses,
    tradingDifference,
    cashStyleSurplus,
    totalSalesPcs,
    totalPurchasePcs,
    balancePcs,
    averageSaleRate,
    averagePurchaseRate,
    transactionCount: purchases.length + sales.length + expenses.length,
    latestTransactionDate,
  };
}

export function buildDailySeries(
  purchases: Purchase[],
  sales: Sale[],
  expenses: Expense[]
): DailySeriesPoint[] {
  const map = new Map<
    string,
    {
      sales: number;
      purchases: number;
      expenses: number;
      salesPcs: number;
      purchasePcs: number;
    }
  >();

  const ensure = (date: string) => {
    if (!map.has(date)) {
      map.set(date, {
        sales: 0,
        purchases: 0,
        expenses: 0,
        salesPcs: 0,
        purchasePcs: 0,
      });
    }
    return map.get(date)!;
  };

  for (const s of sales) {
    const bucket = ensure(s.date);
    bucket.sales = roundCurrency(bucket.sales + s.total_amount);
    bucket.salesPcs += s.pcs;
  }

  for (const p of purchases) {
    const bucket = ensure(p.date);
    bucket.purchases = roundCurrency(bucket.purchases + p.total_amount);
    bucket.purchasePcs += p.pcs;
  }

  for (const e of expenses) {
    const bucket = ensure(e.date);
    bucket.expenses = roundCurrency(bucket.expenses + e.amount);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => {
      const parsed = parseISO(date);
      const label = isValid(parsed) ? format(parsed, "dd MMM") : date;
      return {
        date,
        label,
        sales: v.sales,
        purchases: v.purchases,
        expenses: v.expenses,
        salesPcs: v.salesPcs,
        purchasePcs: v.purchasePcs,
        tradingDifference: roundCurrency(v.sales - v.purchases),
        cashStyleSurplus: roundCurrency(v.sales - v.purchases - v.expenses),
      };
    });
}

function getPeriodKey(
  isoDate: string,
  granularity: "week" | "month" | "year"
): { key: string; label: string } {
  const parsed = parseISO(isoDate);
  if (!isValid(parsed)) {
    return { key: isoDate, label: isoDate };
  }
  if (granularity === "week") {
    const weekStart = startOfWeek(parsed, { weekStartsOn: 1 });
    return {
      key: format(weekStart, "yyyy-MM-dd"),
      label: `Wk ${format(weekStart, "dd MMM")}`,
    };
  }
  if (granularity === "month") {
    return {
      key: format(parsed, "yyyy-MM"),
      label: format(parsed, "MMM yyyy"),
    };
  }
  return {
    key: format(parsed, "yyyy"),
    label: format(parsed, "yyyy"),
  };
}

export function buildPeriodSeries(
  purchases: Purchase[],
  sales: Sale[],
  expenses: Expense[],
  granularity: "week" | "month" | "year"
): PeriodSeriesPoint[] {
  const map = new Map<
    string,
    { label: string; sales: number; purchases: number; expenses: number }
  >();

  const ensure = (date: string) => {
    const { key, label } = getPeriodKey(date, granularity);
    if (!map.has(key)) {
      map.set(key, { label, sales: 0, purchases: 0, expenses: 0 });
    }
    return map.get(key)!;
  };

  for (const s of sales) {
    const b = ensure(s.date);
    b.sales = roundCurrency(b.sales + s.total_amount);
  }
  for (const p of purchases) {
    const b = ensure(p.date);
    b.purchases = roundCurrency(b.purchases + p.total_amount);
  }
  for (const e of expenses) {
    const b = ensure(e.date);
    b.expenses = roundCurrency(b.expenses + e.amount);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, v]) => ({
      period: v.label,
      sales: v.sales,
      purchases: v.purchases,
      expenses: v.expenses,
    }));
}

export function buildExpenseByCategory(
  expenses: Expense[]
): ExpenseCategoryBreakdown[] {
  const map = new Map<string, { amount: number; count: number }>();
  for (const e of expenses) {
    const cat = e.category || "Uncategorized";
    const prev = map.get(cat) ?? { amount: 0, count: 0 };
    map.set(cat, {
      amount: roundCurrency(prev.amount + e.amount),
      count: prev.count + 1,
    });
  }

  return Array.from(map.entries())
    .map(([category, v]) => ({
      category,
      amount: v.amount,
      count: v.count,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function buildDashboardData(params: {
  allPurchases: Purchase[];
  allSales: Sale[];
  allExpenses: Expense[];
  startDate?: string;
  endDate?: string;
}): DashboardData {
  const { allPurchases, allSales, allExpenses, startDate, endDate } = params;

  const filteredPurchases = allPurchases.filter((p) =>
    isDateInRange(p.date, startDate, endDate)
  );
  const filteredSales = allSales.filter((s) =>
    isDateInRange(s.date, startDate, endDate)
  );
  const filteredExpenses = allExpenses.filter((e) =>
    isDateInRange(e.date, startDate, endDate)
  );

  return {
    summary: calculateFinancialSummary(
      filteredPurchases,
      filteredSales,
      filteredExpenses
    ),
    dailySeries: buildDailySeries(
      filteredPurchases,
      filteredSales,
      filteredExpenses
    ),
    weeklySeries: buildPeriodSeries(allPurchases, allSales, allExpenses, "week").slice(-12),
    monthlySeries: buildPeriodSeries(allPurchases, allSales, allExpenses, "month").slice(-12),
    yearlySeries: buildPeriodSeries(allPurchases, allSales, allExpenses, "year"),
    expenseByCategory: buildExpenseByCategory(filteredExpenses),
    recentPurchases: filteredPurchases.slice(0, 5),
    recentSales: filteredSales.slice(0, 5),
    recentExpenses: filteredExpenses.slice(0, 5),
  };
}

export function buildReportData(params: {
  purchases: Purchase[];
  sales: Sale[];
  expenses: Expense[];
}): ReportData {
  const { purchases, sales, expenses } = params;
  return {
    summary: calculateFinancialSummary(purchases, sales, expenses),
    purchases,
    sales,
    expenses,
    dailySummary: buildDailySeries(purchases, sales, expenses),
  };
}
