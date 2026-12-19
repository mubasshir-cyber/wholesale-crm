import { describe, it, expect } from "vitest";
import {
  buildDailySeries,
  buildDashboardData,
  buildExpenseByCategory,
  calculateFinancialSummary,
} from "@/lib/calculations/analytics";
import type { Purchase } from "@/types/purchase";
import type { Sale } from "@/types/sale";
import type { Expense } from "@/types/expense";

const samplePurchases: Purchase[] = [
  {
    purchase_id: "p1",
    date: "2026-12-18",
    product_name: "Cotton Shirt",
    purchase_rate: 200,
    pcs: 100,
    total_amount: 20000,
    notes: "",
    buyer_name: "",
    paid_amount: 0,
    balance_amount: 0,
    shop: "Shop 1",
    created_at: "2026-12-18T10:00:00Z",
    updated_at: "2026-12-18T10:00:00Z",
    is_deleted: false,
  },
  {
    purchase_id: "p2",
    date: "2026-12-19",
    product_name: "Denim Jeans",
    purchase_rate: 500,
    pcs: 20,
    total_amount: 10000,
    notes: "",
    buyer_name: "",
    paid_amount: 0,
    balance_amount: 0,
    shop: "Shop 1",
    created_at: "2026-12-19T10:00:00Z",
    updated_at: "2026-12-19T10:00:00Z",
    is_deleted: false,
  },
];

const sampleSales: Sale[] = [
  {
    sale_id: "s1",
    date: "2026-12-18",
    product_name: "Cotton Shirt",
    sale_rate: 300,
    pcs: 40,
    total_amount: 12000,
    notes: "",
    customer_name: "",
    paid_amount: 0,
    balance_amount: 0,
    shop: "Shop 1",
    created_at: "2026-12-18T12:00:00Z",
    updated_at: "2026-12-18T12:00:00Z",
    is_deleted: false,
  },
  {
    sale_id: "s2",
    date: "2026-12-19",
    product_name: "Denim Jeans",
    sale_rate: 700,
    pcs: 30,
    total_amount: 21000,
    notes: "",
    customer_name: "",
    paid_amount: 0,
    balance_amount: 0,
    shop: "Shop 1",
    created_at: "2026-12-19T12:00:00Z",
    updated_at: "2026-12-19T12:00:00Z",
    is_deleted: false,
  },
];

const sampleExpenses: Expense[] = [
  {
    expense_id: "e1",
    date: "2026-12-18",
    category: "Transport",
    description: "Tempo",
    amount: 500,
    payment_method: "Cash",
    notes: "",
    shop: "Shop 1",
    created_at: "2026-12-18T14:00:00Z",
    updated_at: "2026-12-18T14:00:00Z",
    is_deleted: false,
  },
  {
    expense_id: "e2",
    date: "2026-12-19",
    category: "Labour",
    description: "Loading",
    amount: 1000,
    payment_method: "UPI",
    notes: "",
    shop: "Shop 1",
    created_at: "2026-12-19T14:00:00Z",
    updated_at: "2026-12-19T14:00:00Z",
    is_deleted: false,
  },
];

describe("Financial Calculations", () => {
  it("computes totals, trading difference, cash-style surplus, PCS, and average rates", () => {
    const summary = calculateFinancialSummary(
      samplePurchases,
      sampleSales,
      sampleExpenses
    );

    expect(summary.totalSales).toBe(33000);
    expect(summary.totalPurchases).toBe(30000);
    expect(summary.totalExpenses).toBe(1500);
    expect(summary.tradingDifference).toBe(3000);
    expect(summary.cashStyleSurplus).toBe(1500);
    expect(summary.totalSalesPcs).toBe(70);
    expect(summary.totalPurchasePcs).toBe(120);
    expect(summary.balancePcs).toBe(50);
    expect(summary.averageSaleRate).toBe(471.43);
    expect(summary.averagePurchaseRate).toBe(250);
    expect(summary.transactionCount).toBe(6);
    expect(summary.latestTransactionDate).toBe("2026-12-19");
  });

  it("handles empty datasets without division by zero", () => {
    const summary = calculateFinancialSummary([], [], []);
    expect(summary.totalSales).toBe(0);
    expect(summary.averageSaleRate).toBe(0);
    expect(summary.averagePurchaseRate).toBe(0);
    expect(summary.latestTransactionDate).toBeNull();
  });

  it("builds chronological daily summary and category breakdown", () => {
    const daily = buildDailySeries(samplePurchases, sampleSales, sampleExpenses);
    expect(daily).toHaveLength(2);
    expect(daily[0].date).toBe("2026-12-18");
    expect(daily[0].tradingDifference).toBe(-8000);
    expect(daily[0].cashStyleSurplus).toBe(-8500);
    expect(daily[1].date).toBe("2026-12-19");
    expect(daily[1].tradingDifference).toBe(11000);
    expect(daily[1].cashStyleSurplus).toBe(10000);

    const byCategory = buildExpenseByCategory(sampleExpenses);
    expect(byCategory[0]).toEqual({ category: "Labour", amount: 1000, count: 1 });
    expect(byCategory[1]).toEqual({ category: "Transport", amount: 500, count: 1 });
  });

  it("filters dashboard data by date range", () => {
    const data = buildDashboardData({
      allPurchases: samplePurchases,
      allSales: sampleSales,
      allExpenses: sampleExpenses,
      startDate: "2026-12-19",
      endDate: "2026-12-19",
    });

    expect(data.summary.totalSales).toBe(21000);
    expect(data.summary.totalPurchases).toBe(10000);
    expect(data.summary.totalExpenses).toBe(1000);
    expect(data.summary.tradingDifference).toBe(11000);
    expect(data.summary.cashStyleSurplus).toBe(10000);
  });
});
