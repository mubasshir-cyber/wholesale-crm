import type { Purchase } from "./purchase";
import type { Sale } from "./sale";
import type { Expense } from "./expense";

export interface FinancialSummary {
  totalSales: number;
  totalPurchases: number;
  totalExpenses: number;
  tradingDifference: number;
  cashStyleSurplus: number;
  totalSalesPcs: number;
  totalPurchasePcs: number;
  balancePcs: number;
  averageSaleRate: number;
  averagePurchaseRate: number;
  transactionCount: number;
  latestTransactionDate: string | null;
}

export interface DailySeriesPoint {
  date: string; // YYYY-MM-DD
  label: string;
  sales: number;
  purchases: number;
  expenses: number;
  salesPcs: number;
  purchasePcs: number;
  tradingDifference: number;
  cashStyleSurplus: number;
}

export interface PeriodSeriesPoint {
  period: string;
  sales: number;
  purchases: number;
  expenses: number;
}

export interface ExpenseCategoryBreakdown {
  category: string;
  amount: number;
  count: number;
}

export interface DashboardData {
  summary: FinancialSummary;
  dailySeries: DailySeriesPoint[];
  weeklySeries: PeriodSeriesPoint[];
  monthlySeries: PeriodSeriesPoint[];
  yearlySeries: PeriodSeriesPoint[];
  expenseByCategory: ExpenseCategoryBreakdown[];
  recentPurchases: Purchase[];
  recentSales: Sale[];
  recentExpenses: Expense[];
}

export interface ReportData {
  summary: FinancialSummary;
  purchases: Purchase[];
  sales: Sale[];
  expenses: Expense[];
  dailySummary: DailySeriesPoint[];
}
