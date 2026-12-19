"use client";

import ExcelJS from "exceljs";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatINR } from "@/lib/utils";
import type { Purchase } from "@/types/purchase";
import type { Sale } from "@/types/sale";
import type { Expense } from "@/types/expense";
import type { ReportData } from "@/types/dashboard";

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function exportPurchasesToExcel(
  purchases: Purchase[],
  filename = "purchases-export.xlsx"
) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Purchases");

  sheet.columns = [
    { header: "Date", key: "date", width: 14 },
    { header: "Product Name", key: "product_name", width: 28 },
    { header: "Purchase Rate (INR)", key: "purchase_rate", width: 18 },
    { header: "Quantity (PCS)", key: "pcs", width: 15 },
    { header: "Total Amount (INR)", key: "total_amount", width: 20 },
    { header: "Notes", key: "notes", width: 32 },
  ];

  sheet.getRow(1).font = { bold: true };
  purchases.forEach((p) => {
    sheet.addRow({
      date: p.date,
      product_name: p.product_name,
      purchase_rate: p.purchase_rate,
      pcs: p.pcs,
      total_amount: p.total_amount,
      notes: p.notes,
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    filename
  );
}

export function exportPurchasesToPDF(
  purchases: Purchase[],
  filename = "purchases-export.pdf"
) {
  const doc = new jsPDF();
  doc.setFontSize(14);
  doc.text("Wholesale CRM — Purchases Report", 14, 16);

  const totalAmt = purchases.reduce((sum, p) => sum + p.total_amount, 0);
  const totalPcs = purchases.reduce((sum, p) => sum + p.pcs, 0);
  doc.setFontSize(10);
  doc.text(
    `Entries: ${purchases.length} | Total PCS: ${totalPcs} | Total Amount: ${formatINR(totalAmt)}`,
    14,
    23
  );

  autoTable(doc, {
    startY: 28,
    head: [["Date", "Product", "Rate (INR)", "PCS", "Total (INR)", "Notes"]],
    body: purchases.map((p) => [
      p.date,
      p.product_name,
      p.purchase_rate.toFixed(2),
      String(p.pcs),
      p.total_amount.toFixed(2),
      p.notes || "-",
    ]),
    styles: { fontSize: 8.5 },
    headStyles: { fillColor: [37, 99, 235] },
  });

  doc.save(filename);
}

export async function exportSalesToExcel(
  sales: Sale[],
  filename = "sales-export.xlsx"
) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Sales");

  sheet.columns = [
    { header: "Date", key: "date", width: 14 },
    { header: "Product Name", key: "product_name", width: 28 },
    { header: "Sale Rate (INR)", key: "sale_rate", width: 18 },
    { header: "Quantity (PCS)", key: "pcs", width: 15 },
    { header: "Total Amount (INR)", key: "total_amount", width: 20 },
    { header: "Notes", key: "notes", width: 32 },
  ];

  sheet.getRow(1).font = { bold: true };
  sales.forEach((s) => {
    sheet.addRow({
      date: s.date,
      product_name: s.product_name,
      sale_rate: s.sale_rate,
      pcs: s.pcs,
      total_amount: s.total_amount,
      notes: s.notes,
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    filename
  );
}

export function exportSalesToPDF(
  sales: Sale[],
  filename = "sales-export.pdf"
) {
  const doc = new jsPDF();
  doc.setFontSize(14);
  doc.text("Wholesale CRM — Sales Report", 14, 16);

  const totalAmt = sales.reduce((sum, s) => sum + s.total_amount, 0);
  const totalPcs = sales.reduce((sum, s) => sum + s.pcs, 0);
  doc.setFontSize(10);
  doc.text(
    `Entries: ${sales.length} | Total PCS: ${totalPcs} | Total Amount: ${formatINR(totalAmt)}`,
    14,
    23
  );

  autoTable(doc, {
    startY: 28,
    head: [["Date", "Product", "Rate (INR)", "PCS", "Total (INR)", "Notes"]],
    body: sales.map((s) => [
      s.date,
      s.product_name,
      s.sale_rate.toFixed(2),
      String(s.pcs),
      s.total_amount.toFixed(2),
      s.notes || "-",
    ]),
    styles: { fontSize: 8.5 },
    headStyles: { fillColor: [22, 163, 74] },
  });

  doc.save(filename);
}

export async function exportExpensesToExcel(
  expenses: Expense[],
  filename = "expenses-export.xlsx"
) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Expenses");

  sheet.columns = [
    { header: "Date", key: "date", width: 14 },
    { header: "Category", key: "category", width: 18 },
    { header: "Description", key: "description", width: 30 },
    { header: "Amount (INR)", key: "amount", width: 16 },
    { header: "Payment Method", key: "payment_method", width: 18 },
    { header: "Notes", key: "notes", width: 28 },
  ];

  sheet.getRow(1).font = { bold: true };
  expenses.forEach((e) => {
    sheet.addRow({
      date: e.date,
      category: e.category,
      description: e.description,
      amount: e.amount,
      payment_method: e.payment_method,
      notes: e.notes,
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    filename
  );
}

export function exportExpensesToPDF(
  expenses: Expense[],
  filename = "expenses-export.pdf"
) {
  const doc = new jsPDF();
  doc.setFontSize(14);
  doc.text("Wholesale CRM — Expenses Report", 14, 16);

  const totalAmt = expenses.reduce((sum, e) => sum + e.amount, 0);
  doc.setFontSize(10);
  doc.text(
    `Entries: ${expenses.length} | Total Expenses: ${formatINR(totalAmt)}`,
    14,
    23
  );

  autoTable(doc, {
    startY: 28,
    head: [["Date", "Category", "Description", "Amount (INR)", "Method", "Notes"]],
    body: expenses.map((e) => [
      e.date,
      e.category,
      e.description,
      e.amount.toFixed(2),
      e.payment_method || "-",
      e.notes || "-",
    ]),
    styles: { fontSize: 8.5 },
    headStyles: { fillColor: [245, 158, 11] },
  });

  doc.save(filename);
}

export async function exportFullReportToExcel(
  report: ReportData,
  periodLabel: string,
  filename = "wholesale-crm-report.xlsx"
) {
  const workbook = new ExcelJS.Workbook();

  const summarySheet = workbook.addWorksheet("Summary");
  summarySheet.columns = [
    { header: "Metric", key: "metric", width: 32 },
    { header: "Value", key: "value", width: 22 },
  ];
  summarySheet.getRow(1).font = { bold: true };
  summarySheet.addRows([
    { metric: "Period", value: periodLabel },
    { metric: "Total Sales (INR)", value: report.summary.totalSales },
    { metric: "Total Purchases (INR)", value: report.summary.totalPurchases },
    { metric: "Total Expenses (INR)", value: report.summary.totalExpenses },
    { metric: "Trading Difference (INR)", value: report.summary.tradingDifference },
    { metric: "Cash-style Surplus (INR)", value: report.summary.cashStyleSurplus },
    { metric: "Total Sold PCS", value: report.summary.totalSalesPcs },
    { metric: "Total Purchased PCS", value: report.summary.totalPurchasePcs },
    { metric: "Average Sale Rate (INR)", value: report.summary.averageSaleRate },
    { metric: "Average Purchase Rate (INR)", value: report.summary.averagePurchaseRate },
  ]);

  const dailySheet = workbook.addWorksheet("Daily Summary");
  dailySheet.columns = [
    { header: "Date", key: "date", width: 14 },
    { header: "Sales (INR)", key: "sales", width: 15 },
    { header: "Purchases (INR)", key: "purchases", width: 16 },
    { header: "Expenses (INR)", key: "expenses", width: 15 },
    { header: "Trading Diff (INR)", key: "tradingDifference", width: 18 },
    { header: "Cash Surplus (INR)", key: "cashStyleSurplus", width: 18 },
    { header: "Sales PCS", key: "salesPcs", width: 12 },
    { header: "Purchase PCS", key: "purchasePcs", width: 14 },
  ];
  dailySheet.getRow(1).font = { bold: true };
  report.dailySummary.forEach((d) => dailySheet.addRow(d));

  const purchasesSheet = workbook.addWorksheet("Purchases");
  purchasesSheet.columns = [
    { header: "Date", key: "date", width: 14 },
    { header: "Product", key: "product_name", width: 26 },
    { header: "Rate (INR)", key: "purchase_rate", width: 14 },
    { header: "PCS", key: "pcs", width: 10 },
    { header: "Total (INR)", key: "total_amount", width: 16 },
  ];
  purchasesSheet.getRow(1).font = { bold: true };
  report.purchases.forEach((p) => purchasesSheet.addRow(p));

  const salesSheet = workbook.addWorksheet("Sales");
  salesSheet.columns = [
    { header: "Date", key: "date", width: 14 },
    { header: "Product", key: "product_name", width: 26 },
    { header: "Rate (INR)", key: "sale_rate", width: 14 },
    { header: "PCS", key: "pcs", width: 10 },
    { header: "Total (INR)", key: "total_amount", width: 16 },
  ];
  salesSheet.getRow(1).font = { bold: true };
  report.sales.forEach((s) => salesSheet.addRow(s));

  const expensesSheet = workbook.addWorksheet("Expenses");
  expensesSheet.columns = [
    { header: "Date", key: "date", width: 14 },
    { header: "Category", key: "category", width: 18 },
    { header: "Description", key: "description", width: 28 },
    { header: "Amount (INR)", key: "amount", width: 16 },
  ];
  expensesSheet.getRow(1).font = { bold: true };
  report.expenses.forEach((e) => expensesSheet.addRow(e));

  const buffer = await workbook.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    filename
  );
}

export function exportFullReportToPDF(
  report: ReportData,
  periodLabel: string,
  filename = "wholesale-crm-report.pdf"
) {
  const doc = new jsPDF();
  doc.setFontSize(15);
  doc.text("Wholesale CRM — Business Report", 14, 16);
  doc.setFontSize(10);
  doc.text(`Period: ${periodLabel}`, 14, 23);

  autoTable(doc, {
    startY: 28,
    head: [["Metric", "Value"]],
    body: [
      ["Total Sales", formatINR(report.summary.totalSales)],
      ["Total Purchases", formatINR(report.summary.totalPurchases)],
      ["Total Expenses", formatINR(report.summary.totalExpenses)],
      ["Trading Difference", formatINR(report.summary.tradingDifference)],
      ["Cash-style Surplus", formatINR(report.summary.cashStyleSurplus)],
      ["Total Sold PCS", String(report.summary.totalSalesPcs)],
      ["Total Purchased PCS", String(report.summary.totalPurchasePcs)],
      ["Average Sale Rate", formatINR(report.summary.averageSaleRate)],
      ["Average Purchase Rate", formatINR(report.summary.averagePurchaseRate)],
    ],
    styles: { fontSize: 9 },
    headStyles: { fillColor: [37, 99, 235] },
  });

  if (report.dailySummary.length > 0) {
    const nextY = (doc as unknown as { lastAutoTable: { finalY: number } })
      .lastAutoTable.finalY + 10;
    doc.setFontSize(12);
    doc.text("Daily Summary", 14, nextY);
    autoTable(doc, {
      startY: nextY + 4,
      head: [
        [
          "Date",
          "Sales",
          "Purchases",
          "Expenses",
          "Trading Diff",
          "Cash Surplus",
          "Sold PCS",
          "Buy PCS",
        ],
      ],
      body: report.dailySummary.map((d) => [
        d.date,
        d.sales.toFixed(2),
        d.purchases.toFixed(2),
        d.expenses.toFixed(2),
        d.tradingDifference.toFixed(2),
        d.cashStyleSurplus.toFixed(2),
        String(d.salesPcs),
        String(d.purchasePcs),
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [15, 23, 42] },
    });
  }

  doc.save(filename);
}
