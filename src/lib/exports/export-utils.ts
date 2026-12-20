"use client";

import ExcelJS from "exceljs";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { getHeaderDateIST } from "@/lib/date-utils";
import type { Purchase } from "@/types/purchase";
import type { Sale } from "@/types/sale";
import type { Expense } from "@/types/expense";
import type { Saving } from "@/types/saving";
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

/**
 * Formats INR cleanly for jsPDF's built-in Helvetica font (which lacks the ₹ glyph).
 */
function formatPDFINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(safe));
  return safe < 0 ? `-Rs. ${formatted}` : `Rs. ${formatted}`;
}

function addPDFHeaderAndFooter(
  doc: jsPDF,
  businessName: string,
  reportTitle: string,
  subtitle: string
) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const generatedAt = `Generated: ${getHeaderDateIST()} IST`;

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);

    // Top Header Bar
    doc.setFillColor(15, 23, 42); // #0F172A
    doc.rect(0, 0, pageWidth, 22, "F");
    doc.setFillColor(37, 99, 235); // #2563EB accent strip
    doc.rect(0, 22, pageWidth, 1.5, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(businessName || "Wholesale CRM", 14, 10.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(203, 213, 225);
    doc.text(reportTitle, 14, 17);

    doc.setFontSize(8);
    doc.text(generatedAt, pageWidth - 14, 10.5, { align: "right" });
    doc.text(subtitle, pageWidth - 14, 17, { align: "right" });

    // Footer
    doc.setDrawColor(226, 232, 240);
    doc.line(14, pageHeight - 14, pageWidth - 14, pageHeight - 14);
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8);
    doc.text(
      `${businessName || "Wholesale CRM"} • Confidential Business Report`,
      14,
      pageHeight - 8.5
    );
    doc.text(
      `Page ${i} of ${pageCount}`,
      pageWidth - 14,
      pageHeight - 8.5,
      { align: "right" }
    );
  }
}

function styleExcelHeaderBlock(
  sheet: ExcelJS.Worksheet,
  businessName: string,
  title: string,
  subtitle: string,
  colCount: number
) {
  sheet.insertRow(1, [businessName || "Wholesale CRM"]);
  sheet.insertRow(2, [`${title} - ${subtitle} (Generated: ${getHeaderDateIST()} IST)`]);
  sheet.insertRow(3, []);

  sheet.mergeCells(1, 1, 1, colCount);
  sheet.mergeCells(2, 1, 2, colCount);

  const r1 = sheet.getRow(1);
  r1.font = { bold: true, size: 13, color: { argb: "FFFFFFFF" } };
  r1.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0F172A" },
  };
  r1.height = 24;
  r1.alignment = { vertical: "middle", horizontal: "left" };

  const r2 = sheet.getRow(2);
  r2.font = { italic: true, size: 9.5, color: { argb: "FF475569" } };
  r2.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF8FAFC" },
  };
  r2.height = 18;
  r2.alignment = { vertical: "middle", horizontal: "left" };

  const headerRow = sheet.getRow(4);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF2563EB" },
  };
  headerRow.height = 20;
}

function addExcelFooterRow(
  sheet: ExcelJS.Worksheet,
  businessName: string,
  colCount: number
) {
  sheet.addRow([]);
  const footerRow = sheet.addRow([
    `${businessName || "Wholesale CRM"} • Exported ${getHeaderDateIST()} IST`,
  ]);
  sheet.mergeCells(footerRow.number, 1, footerRow.number, colCount);
  footerRow.font = { italic: true, size: 9, color: { argb: "FF64748B" } };
}

export async function exportPurchasesToExcel(
  purchases: Purchase[],
  filename = "purchases-export.xlsx",
  businessName = "Wholesale CRM"
) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Purchases");

  sheet.columns = [
    { header: "Date", key: "date", width: 14 },
    { header: "Product Name", key: "product_name", width: 24 },
    { header: "Buyer", key: "buyer_name", width: 20 },
    { header: "Purchase Rate (INR)", key: "purchase_rate", width: 18 },
    { header: "Quantity (PCS)", key: "pcs", width: 14 },
    { header: "Total Amount (INR)", key: "total_amount", width: 18 },
    { header: "Paid (INR)", key: "paid_amount", width: 16 },
    { header: "Balance (INR)", key: "balance_amount", width: 16 },
    { header: "Notes", key: "notes", width: 26 },
  ];

  purchases.forEach((p) => {
    const row = sheet.addRow({
      date: p.date,
      product_name: p.product_name || "-",
      buyer_name: p.buyer_name || "-",
      purchase_rate: p.purchase_rate,
      pcs: p.pcs,
      total_amount: p.total_amount,
      paid_amount: p.paid_amount,
      balance_amount: p.balance_amount,
      notes: p.notes || "-",
    });
    [4, 6, 7, 8].forEach((c) => {
      row.getCell(c).numFmt = '"₹"#,##0.00';
    });
  });

  const totalPcs = purchases.reduce((s, p) => s + p.pcs, 0);
  const totalAmt = purchases.reduce((s, p) => s + p.total_amount, 0);
  const totalPaid = purchases.reduce((s, p) => s + p.paid_amount, 0);
  const totalBal = purchases.reduce((s, p) => s + p.balance_amount, 0);
  const totRow = sheet.addRow({
    date: "TOTAL",
    product_name: `${purchases.length} entries`,
    buyer_name: "",
    purchase_rate: "",
    pcs: totalPcs,
    total_amount: totalAmt,
    paid_amount: totalPaid,
    balance_amount: totalBal,
    notes: "",
  });
  totRow.font = { bold: true };
  [6, 7, 8].forEach((c) => {
    totRow.getCell(c).numFmt = '"₹"#,##0.00';
  });

  styleExcelHeaderBlock(
    sheet,
    businessName,
    "Purchases Report",
    `${purchases.length} entries`,
    9
  );
  addExcelFooterRow(sheet, businessName, 9);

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
  filename = "purchases-export.pdf",
  businessName = "Wholesale CRM"
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const totalAmt = purchases.reduce((sum, p) => sum + p.total_amount, 0);
  const totalPaid = purchases.reduce((sum, p) => sum + p.paid_amount, 0);
  const totalBal = purchases.reduce((sum, p) => sum + p.balance_amount, 0);
  const totalPcs = purchases.reduce((sum, p) => sum + p.pcs, 0);

  autoTable(doc, {
    startY: 30,
    margin: { top: 30, bottom: 20 },
    head: [["Date", "Product", "Buyer", "Rate", "PCS", "Total", "Paid", "Balance"]],
    body: purchases.map((p) => [
      p.date,
      p.product_name || "-",
      p.buyer_name || "-",
      formatPDFINR(p.purchase_rate),
      String(p.pcs),
      formatPDFINR(p.total_amount),
      formatPDFINR(p.paid_amount),
      formatPDFINR(p.balance_amount),
    ]),
    foot: [
      [
        "TOTAL",
        `${purchases.length} entries`,
        "",
        "",
        String(totalPcs),
        formatPDFINR(totalAmt),
        formatPDFINR(totalPaid),
        formatPDFINR(totalBal),
      ],
    ],
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [37, 99, 235] },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: "bold" },
    columnStyles: {
      3: { halign: "right" },
      4: { halign: "right" },
      5: { halign: "right" },
      6: { halign: "right" },
      7: { halign: "right" },
    },
  });

  addPDFHeaderAndFooter(
    doc,
    businessName,
    "Purchases Report",
    `Entries: ${purchases.length} | PCS: ${totalPcs}`
  );
  doc.save(filename);
}

export async function exportSalesToExcel(
  sales: Sale[],
  filename = "sales-export.xlsx",
  businessName = "Wholesale CRM"
) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Sales");

  sheet.columns = [
    { header: "Date", key: "date", width: 14 },
    { header: "Product Name", key: "product_name", width: 24 },
    { header: "Customer", key: "customer_name", width: 20 },
    { header: "Sale Rate (INR)", key: "sale_rate", width: 18 },
    { header: "Quantity (PCS)", key: "pcs", width: 14 },
    { header: "Total Amount (INR)", key: "total_amount", width: 18 },
    { header: "Paid (INR)", key: "paid_amount", width: 16 },
    { header: "Balance (INR)", key: "balance_amount", width: 16 },
    { header: "Notes", key: "notes", width: 26 },
  ];

  sales.forEach((s) => {
    const row = sheet.addRow({
      date: s.date,
      product_name: s.product_name || "-",
      customer_name: s.customer_name || "-",
      sale_rate: s.sale_rate,
      pcs: s.pcs,
      total_amount: s.total_amount,
      paid_amount: s.paid_amount,
      balance_amount: s.balance_amount,
      notes: s.notes || "-",
    });
    [4, 6, 7, 8].forEach((c) => {
      row.getCell(c).numFmt = '"₹"#,##0.00';
    });
  });

  const totalPcs = sales.reduce((sum, s) => sum + s.pcs, 0);
  const totalAmt = sales.reduce((sum, s) => sum + s.total_amount, 0);
  const totalPaid = sales.reduce((sum, s) => sum + s.paid_amount, 0);
  const totalBal = sales.reduce((sum, s) => sum + s.balance_amount, 0);
  const totRow = sheet.addRow({
    date: "TOTAL",
    product_name: `${sales.length} entries`,
    customer_name: "",
    sale_rate: "",
    pcs: totalPcs,
    total_amount: totalAmt,
    paid_amount: totalPaid,
    balance_amount: totalBal,
    notes: "",
  });
  totRow.font = { bold: true };
  [6, 7, 8].forEach((c) => {
    totRow.getCell(c).numFmt = '"₹"#,##0.00';
  });

  styleExcelHeaderBlock(
    sheet,
    businessName,
    "Sales Report",
    `${sales.length} entries`,
    9
  );
  addExcelFooterRow(sheet, businessName, 9);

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
  filename = "sales-export.pdf",
  businessName = "Wholesale CRM"
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const totalAmt = sales.reduce((sum, s) => sum + s.total_amount, 0);
  const totalPaid = sales.reduce((sum, s) => sum + s.paid_amount, 0);
  const totalBal = sales.reduce((sum, s) => sum + s.balance_amount, 0);
  const totalPcs = sales.reduce((sum, s) => sum + s.pcs, 0);

  autoTable(doc, {
    startY: 30,
    margin: { top: 30, bottom: 20 },
    head: [["Date", "Product", "Customer", "Rate", "PCS", "Total", "Paid", "Balance"]],
    body: sales.map((s) => [
      s.date,
      s.product_name || "-",
      s.customer_name || "-",
      formatPDFINR(s.sale_rate),
      String(s.pcs),
      formatPDFINR(s.total_amount),
      formatPDFINR(s.paid_amount),
      formatPDFINR(s.balance_amount),
    ]),
    foot: [
      [
        "TOTAL",
        `${sales.length} entries`,
        "",
        "",
        String(totalPcs),
        formatPDFINR(totalAmt),
        formatPDFINR(totalPaid),
        formatPDFINR(totalBal),
      ],
    ],
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [22, 163, 74] },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: "bold" },
    columnStyles: {
      3: { halign: "right" },
      4: { halign: "right" },
      5: { halign: "right" },
      6: { halign: "right" },
      7: { halign: "right" },
    },
  });

  addPDFHeaderAndFooter(
    doc,
    businessName,
    "Sales Report",
    `Entries: ${sales.length} | PCS: ${totalPcs}`
  );
  doc.save(filename);
}

export async function exportExpensesToExcel(
  expenses: Expense[],
  filename = "expenses-export.xlsx",
  businessName = "Wholesale CRM"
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

  expenses.forEach((e) => {
    const row = sheet.addRow({
      date: e.date,
      category: e.category || "-",
      description: e.description || "-",
      amount: e.amount,
      payment_method: e.payment_method || "-",
      notes: e.notes || "-",
    });
    row.getCell(4).numFmt = '"₹"#,##0.00';
  });

  const totalAmt = expenses.reduce((sum, e) => sum + e.amount, 0);
  const totRow = sheet.addRow({
    date: "TOTAL",
    category: `${expenses.length} entries`,
    description: "",
    amount: totalAmt,
    payment_method: "",
    notes: "",
  });
  totRow.font = { bold: true };
  totRow.getCell(4).numFmt = '"₹"#,##0.00';

  styleExcelHeaderBlock(
    sheet,
    businessName,
    "Expenses Report",
    `${expenses.length} entries`,
    6
  );
  addExcelFooterRow(sheet, businessName, 6);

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
  filename = "expenses-export.pdf",
  businessName = "Wholesale CRM"
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const totalAmt = expenses.reduce((sum, e) => sum + e.amount, 0);

  autoTable(doc, {
    startY: 30,
    margin: { top: 30, bottom: 20 },
    head: [["Date", "Category", "Description", "Amount", "Method", "Notes"]],
    body: expenses.map((e) => [
      e.date,
      e.category || "-",
      e.description || "-",
      formatPDFINR(e.amount),
      e.payment_method || "-",
      e.notes || "-",
    ]),
    foot: [
      ["TOTAL", `${expenses.length} entries`, "", formatPDFINR(totalAmt), "", ""],
    ],
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [245, 158, 11] },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: "bold" },
    columnStyles: {
      3: { halign: "right" },
    },
  });

  addPDFHeaderAndFooter(
    doc,
    businessName,
    "Expenses Report",
    `Entries: ${expenses.length} | Total: ${formatPDFINR(totalAmt)}`
  );
  doc.save(filename);
}

export async function exportSavingsToExcel(
  savings: Saving[],
  filename = "savings-export.xlsx",
  businessName = "Wholesale CRM"
) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Bank Savings");

  sheet.columns = [
    { header: "Date", key: "date", width: 14 },
    { header: "Type", key: "entry_type", width: 14 },
    { header: "Bank / Account", key: "account_name", width: 26 },
    { header: "Amount (INR)", key: "amount", width: 18 },
    { header: "Notes", key: "notes", width: 32 },
  ];

  savings.forEach((s) => {
    const row = sheet.addRow({
      date: s.date,
      entry_type: s.entry_type === "deposit" ? "Deposit (+)" : "Withdrawal (-)",
      account_name: s.account_name || "-",
      amount: s.amount,
      notes: s.notes || "-",
    });
    row.getCell(4).numFmt = '"₹"#,##0.00';
  });

  const net = savings.reduce(
    (sum, s) => (s.entry_type === "deposit" ? sum + s.amount : sum - s.amount),
    0
  );
  const totRow = sheet.addRow({
    date: "NET SAVED",
    entry_type: `${savings.length} entries`,
    account_name: "",
    amount: net,
    notes: "",
  });
  totRow.font = { bold: true };
  totRow.getCell(4).numFmt = '"₹"#,##0.00';

  styleExcelHeaderBlock(
    sheet,
    businessName,
    "Bank Savings Report",
    `${savings.length} entries`,
    5
  );
  addExcelFooterRow(sheet, businessName, 5);

  const buffer = await workbook.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    filename
  );
}

export function exportSavingsToPDF(
  savings: Saving[],
  filename = "savings-export.pdf",
  businessName = "Wholesale CRM"
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const net = savings.reduce(
    (sum, s) => (s.entry_type === "deposit" ? sum + s.amount : sum - s.amount),
    0
  );

  autoTable(doc, {
    startY: 30,
    margin: { top: 30, bottom: 20 },
    head: [["Date", "Type", "Bank / Account", "Amount", "Notes"]],
    body: savings.map((s) => [
      s.date,
      s.entry_type === "deposit" ? "Deposit (+)" : "Withdrawal (-)",
      s.account_name || "-",
      formatPDFINR(s.amount),
      s.notes || "-",
    ]),
    foot: [
      ["NET SAVED", `${savings.length} entries`, "", formatPDFINR(net), ""],
    ],
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [37, 99, 235] },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: "bold" },
    columnStyles: {
      3: { halign: "right" },
    },
  });

  addPDFHeaderAndFooter(
    doc,
    businessName,
    "Bank Savings Report",
    `Entries: ${savings.length} | Net Saved: ${formatPDFINR(net)}`
  );
  doc.save(filename);
}

export async function exportFullReportToExcel(
  report: ReportData,
  periodLabel: string,
  filename = "wholesale-crm-report.xlsx",
  businessName = "Wholesale CRM"
) {
  const workbook = new ExcelJS.Workbook();

  const summarySheet = workbook.addWorksheet("Summary");
  summarySheet.columns = [
    { header: "Metric", key: "metric", width: 32 },
    { header: "Value", key: "value", width: 22 },
  ];
  const summaryRows: { metric: string; value: string | number; isCurrency?: boolean }[] = [
    { metric: "Period", value: periodLabel },
    { metric: "Total Sales (INR)", value: report.summary.totalSales, isCurrency: true },
    { metric: "Total Purchases (INR)", value: report.summary.totalPurchases, isCurrency: true },
    { metric: "Total Expenses (INR)", value: report.summary.totalExpenses, isCurrency: true },
    { metric: "Trading Difference (INR)", value: report.summary.tradingDifference, isCurrency: true },
    { metric: "Cash-style Surplus (INR)", value: report.summary.cashStyleSurplus, isCurrency: true },
    { metric: "Total Sold PCS", value: report.summary.totalSalesPcs },
    { metric: "Total Purchased PCS", value: report.summary.totalPurchasePcs },
    { metric: "Balance PCS", value: report.summary.balancePcs },
    { metric: "Average Sale Rate (INR)", value: report.summary.averageSaleRate, isCurrency: true },
    { metric: "Average Purchase Rate (INR)", value: report.summary.averagePurchaseRate, isCurrency: true },
  ];
  summaryRows.forEach((item) => {
    const r = summarySheet.addRow({ metric: item.metric, value: item.value });
    if (item.isCurrency) r.getCell(2).numFmt = '"₹"#,##0.00';
  });
  styleExcelHeaderBlock(summarySheet, businessName, "Business Summary", periodLabel, 2);
  addExcelFooterRow(summarySheet, businessName, 2);

  const dailySheet = workbook.addWorksheet("Daily Summary");
  dailySheet.columns = [
    { header: "Date", key: "date", width: 14 },
    { header: "Sales (INR)", key: "sales", width: 16 },
    { header: "Purchases (INR)", key: "purchases", width: 16 },
    { header: "Expenses (INR)", key: "expenses", width: 16 },
    { header: "Trading Diff (INR)", key: "tradingDifference", width: 18 },
    { header: "Cash Surplus (INR)", key: "cashStyleSurplus", width: 18 },
    { header: "Sales PCS", key: "salesPcs", width: 12 },
    { header: "Purchase PCS", key: "purchasePcs", width: 14 },
  ];
  report.dailySummary.forEach((d) => {
    const r = dailySheet.addRow(d);
    [2, 3, 4, 5, 6].forEach((c) => {
      r.getCell(c).numFmt = '"₹"#,##0.00';
    });
  });
  styleExcelHeaderBlock(dailySheet, businessName, "Daily Summary", periodLabel, 8);
  addExcelFooterRow(dailySheet, businessName, 8);

  const purchasesSheet = workbook.addWorksheet("Purchases");
  purchasesSheet.columns = [
    { header: "Date", key: "date", width: 14 },
    { header: "Product", key: "product_name", width: 22 },
    { header: "Buyer", key: "buyer_name", width: 18 },
    { header: "Rate (INR)", key: "purchase_rate", width: 14 },
    { header: "PCS", key: "pcs", width: 10 },
    { header: "Total (INR)", key: "total_amount", width: 16 },
    { header: "Paid (INR)", key: "paid_amount", width: 14 },
    { header: "Balance (INR)", key: "balance_amount", width: 14 },
  ];
  report.purchases.forEach((p) => {
    const r = purchasesSheet.addRow({
      ...p,
      product_name: p.product_name || "-",
      buyer_name: p.buyer_name || "-",
    });
    [4, 6, 7, 8].forEach((c) => {
      r.getCell(c).numFmt = '"₹"#,##0.00';
    });
  });
  styleExcelHeaderBlock(purchasesSheet, businessName, "Purchases", periodLabel, 8);
  addExcelFooterRow(purchasesSheet, businessName, 8);

  const salesSheet = workbook.addWorksheet("Sales");
  salesSheet.columns = [
    { header: "Date", key: "date", width: 14 },
    { header: "Product", key: "product_name", width: 22 },
    { header: "Customer", key: "customer_name", width: 18 },
    { header: "Rate (INR)", key: "sale_rate", width: 14 },
    { header: "PCS", key: "pcs", width: 10 },
    { header: "Total (INR)", key: "total_amount", width: 16 },
    { header: "Paid (INR)", key: "paid_amount", width: 14 },
    { header: "Balance (INR)", key: "balance_amount", width: 14 },
  ];
  report.sales.forEach((s) => {
    const r = salesSheet.addRow({
      ...s,
      product_name: s.product_name || "-",
      customer_name: s.customer_name || "-",
    });
    [4, 6, 7, 8].forEach((c) => {
      r.getCell(c).numFmt = '"₹"#,##0.00';
    });
  });
  styleExcelHeaderBlock(salesSheet, businessName, "Sales", periodLabel, 8);
  addExcelFooterRow(salesSheet, businessName, 8);

  const expensesSheet = workbook.addWorksheet("Expenses");
  expensesSheet.columns = [
    { header: "Date", key: "date", width: 14 },
    { header: "Category", key: "category", width: 18 },
    { header: "Description", key: "description", width: 28 },
    { header: "Amount (INR)", key: "amount", width: 16 },
  ];
  report.expenses.forEach((e) => {
    const r = expensesSheet.addRow(e);
    r.getCell(4).numFmt = '"₹"#,##0.00';
  });
  styleExcelHeaderBlock(expensesSheet, businessName, "Expenses", periodLabel, 4);
  addExcelFooterRow(expensesSheet, businessName, 4);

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
  filename = "wholesale-crm-report.pdf",
  businessName = "Wholesale CRM"
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  autoTable(doc, {
    startY: 30,
    margin: { top: 30, bottom: 20 },
    head: [["Summary Metric", "Value"]],
    body: [
      ["Total Sales", formatPDFINR(report.summary.totalSales)],
      ["Total Purchases", formatPDFINR(report.summary.totalPurchases)],
      ["Total Expenses", formatPDFINR(report.summary.totalExpenses)],
      ["Trading Difference", formatPDFINR(report.summary.tradingDifference)],
      ["Cash-style Surplus", formatPDFINR(report.summary.cashStyleSurplus)],
      ["Total Sold PCS", `${report.summary.totalSalesPcs} PCS`],
      ["Total Purchased PCS", `${report.summary.totalPurchasePcs} PCS`],
      ["Balance PCS", `${report.summary.balancePcs} PCS`],
      ["Average Sale Rate", formatPDFINR(report.summary.averageSaleRate)],
      ["Average Purchase Rate", formatPDFINR(report.summary.averagePurchaseRate)],
    ],
    styles: { fontSize: 9, cellPadding: 2.5 },
    headStyles: { fillColor: [37, 99, 235] },
    columnStyles: { 1: { halign: "right", fontStyle: "bold" } },
  });

  if (report.dailySummary.length > 0) {
    const nextY =
      (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
        .finalY + 8;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text("Daily Summary", 14, nextY);

    autoTable(doc, {
      startY: nextY + 3,
      margin: { top: 30, bottom: 20 },
      head: [
        [
          "Date",
          "Sales",
          "Purchases",
          "Expenses",
          "Trading Diff",
          "Cash Surplus",
          "Sold",
          "Buy",
        ],
      ],
      body: report.dailySummary.map((d) => [
        d.date,
        formatPDFINR(d.sales),
        formatPDFINR(d.purchases),
        formatPDFINR(d.expenses),
        formatPDFINR(d.tradingDifference),
        formatPDFINR(d.cashStyleSurplus),
        String(d.salesPcs),
        String(d.purchasePcs),
      ]),
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [15, 23, 42] },
      columnStyles: {
        1: { halign: "right" },
        2: { halign: "right" },
        3: { halign: "right" },
        4: { halign: "right" },
        5: { halign: "right" },
        6: { halign: "right" },
        7: { halign: "right" },
      },
    });
  }

  if (report.purchases.length > 0) {
    const nextY =
      (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
        .finalY + 8;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text("Purchase Report", 14, nextY);

    autoTable(doc, {
      startY: nextY + 3,
      margin: { top: 30, bottom: 20 },
      head: [["Date", "Product", "Buyer", "Rate", "PCS", "Total", "Paid", "Balance"]],
      body: report.purchases.map((p) => [
        p.date,
        p.product_name || "-",
        p.buyer_name || "-",
        formatPDFINR(p.purchase_rate),
        String(p.pcs),
        formatPDFINR(p.total_amount),
        formatPDFINR(p.paid_amount),
        formatPDFINR(p.balance_amount),
      ]),
      styles: { fontSize: 7, cellPadding: 1.8 },
      headStyles: { fillColor: [37, 99, 235] },
      columnStyles: {
        3: { halign: "right" },
        4: { halign: "right" },
        5: { halign: "right" },
        6: { halign: "right" },
        7: { halign: "right" },
      },
    });
  }

  if (report.sales.length > 0) {
    const nextY =
      (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
        .finalY + 8;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text("Sales Report", 14, nextY);

    autoTable(doc, {
      startY: nextY + 3,
      margin: { top: 30, bottom: 20 },
      head: [["Date", "Product", "Customer", "Rate", "PCS", "Total", "Paid", "Balance"]],
      body: report.sales.map((s) => [
        s.date,
        s.product_name || "-",
        s.customer_name || "-",
        formatPDFINR(s.sale_rate),
        String(s.pcs),
        formatPDFINR(s.total_amount),
        formatPDFINR(s.paid_amount),
        formatPDFINR(s.balance_amount),
      ]),
      styles: { fontSize: 7, cellPadding: 1.8 },
      headStyles: { fillColor: [22, 163, 74] },
      columnStyles: {
        3: { halign: "right" },
        4: { halign: "right" },
        5: { halign: "right" },
        6: { halign: "right" },
        7: { halign: "right" },
      },
    });
  }

  addPDFHeaderAndFooter(
    doc,
    businessName,
    "Business Report",
    `Period: ${periodLabel}`
  );
  doc.save(filename);
}
