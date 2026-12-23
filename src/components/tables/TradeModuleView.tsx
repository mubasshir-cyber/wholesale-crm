"use client";

import React from "react";
import { useForm, Controller } from "react-hook-form";
import {
  Plus,
  Search,
  ArrowUpDown,
  Pencil,
  Trash2,
  FileSpreadsheet,
  FileText,
  FileDown,
  MessageCircle,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { ProductAutocomplete } from "@/components/forms/ProductAutocomplete";
import { DeleteConfirmDialog } from "@/components/forms/DeleteConfirmDialog";
import { DataPagination } from "@/components/tables/DataPagination";
import { formatDisplayDate, getTodayIST } from "@/lib/date-utils";
import { useAppSettings } from "@/components/layout/SettingsContext";
import { formatINR, formatNumber, roundCurrency } from "@/lib/utils";
import {
  getClientCache,
  invalidateClientCache,
  setClientCache,
} from "@/lib/client-cache";
import {
  buildWhatsAppShareUrl,
  exportPurchasesToExcel,
  exportPurchasesToPDF,
  exportSalesToExcel,
  exportSalesToPDF,
  exportTradeInvoicePDF,
} from "@/lib/exports/export-utils";
import { purchaseSchema } from "@/lib/validations/purchase";
import { saleSchema } from "@/lib/validations/sale";
import { PAYMENT_METHODS } from "@/config/constants";
import type { Purchase } from "@/types/purchase";
import type { Sale } from "@/types/sale";
import type { PartyWithBalance } from "@/types/party";

type TradeMode = "purchase" | "sale";

interface TradeFormValues {
  date: string;
  product_name: string;
  rate: number;
  pcs: number;
  notes?: string;
}

const PAGE_SIZE = 10;

export function TradeModuleView({ mode }: { mode: TradeMode }) {
  const { settings, activeSettings, activeShop } = useAppSettings();
  const isPurchase = mode === "purchase";
  const endpoint = isPurchase ? "/api/purchases" : "/api/sales";
  const singular = isPurchase ? "Purchase" : "Sale";
  const plural = isPurchase ? "Purchases" : "Sales";

  const [records, setRecords] = React.useState<(Purchase | Sale)[]>([]);
  const [allPurchases, setAllPurchases] = React.useState<Purchase[]>([]);
  const [allSales, setAllSales] = React.useState<Sale[]>([]);
  const [parties, setParties] = React.useState<PartyWithBalance[]>([]);
  const [suggestions, setSuggestions] = React.useState<string[]>([]);

  // Bidirectional Total Amount state + Buyer/Customer payment state
  const [totalAmountInput, setTotalAmountInput] = React.useState<string>("0");
  const [partySearch, setPartySearch] = React.useState("");
  const [partyDropdownOpen, setPartyDropdownOpen] = React.useState(false);
  const [selectedParty, setSelectedParty] =
    React.useState<PartyWithBalance | null>(null);
  const [payingNow, setPayingNow] = React.useState<string>("");
  const [advanceConfirmed, setAdvanceConfirmed] = React.useState(false);
  const [paymentMethod, setPaymentMethod] = React.useState<string>("Cash");
  const [itemShop, setItemShop] = React.useState<string>("Shop 1");
  const partyBoxRef = React.useRef<HTMLDivElement>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Filters & sorting
  const [search, setSearch] = React.useState("");
  const [productFilter, setProductFilter] = React.useState("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [sortDir, setSortDir] = React.useState<"desc" | "asc">("desc");
  const [page, setPage] = React.useState(1);

  // Dialog states
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<Purchase | Sale | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = React.useState<
    Purchase | Sale | null
  >(null);

  const form = useForm<TradeFormValues>({
    defaultValues: {
      date: "",
      product_name: "",
      rate: 0,
      pcs: 1,
      notes: "",
    },
  });

  const watchRate = form.watch("rate");
  const watchPcs = form.watch("pcs");
  const liveTotal = roundCurrency(
    (Number(watchRate) || 0) * (Number(watchPcs) || 0)
  );

  const payingNowNum = roundCurrency(Number(payingNow) || 0);
  const partyPrevBalance = selectedParty?.balance ?? 0;
  const totalPayable = editingItem
    ? Math.max(0, liveTotal)
    : Math.max(0, roundCurrency(partyPrevBalance + liveTotal));
  const extraAdvanceAmount =
    partySearch.trim().length > 0 && payingNowNum > totalPayable
      ? roundCurrency(payingNowNum - totalPayable)
      : 0;
  const netRemainingBalance = editingItem
    ? roundCurrency(liveTotal - payingNowNum)
    : roundCurrency(partyPrevBalance + liveTotal - payingNowNum);

  React.useEffect(() => {
    if (extraAdvanceAmount <= 0 && advanceConfirmed) {
      setAdvanceConfirmed(false);
    }
  }, [extraAdvanceAmount, advanceConfirmed]);

  React.useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        partyBoxRef.current &&
        !partyBoxRef.current.contains(e.target as Node)
      ) {
        setPartyDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredParties = React.useMemo(() => {
    const shopParties = parties.filter(
      (c) => (c.shop || "Shop 1") === itemShop
    );
    const q = partySearch.trim().toLowerCase();
    if (!q) return shopParties.slice(0, 12);
    return shopParties
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [parties, partySearch, itemShop]);

  const fetchData = React.useCallback(async () => {
    const cachedList = getClientCache<(Purchase | Sale)[]>(endpoint);
    const cachedProducts = getClientCache<string[]>("/api/products");
    const cachedPurchases = isPurchase
      ? null
      : getClientCache<Purchase[]>("/api/purchases");
    const cachedSales = isPurchase
      ? getClientCache<Sale[]>("/api/sales")
      : null;

    const partyEndpoint = isPurchase
      ? "/api/parties?type=buyer"
      : "/api/parties?type=customer";
    const cachedParties = getClientCache<PartyWithBalance[]>(partyEndpoint);
    if (cachedParties) setParties(cachedParties);

    if (cachedList) {
      setRecords(cachedList);
      if (cachedProducts) setSuggestions(cachedProducts);
      if (cachedPurchases) {
        setAllPurchases(cachedPurchases);
      }
      if (cachedSales) {
        setAllSales(cachedSales);
      }
      setLoading(false);
    } else {
      setLoading(true);
    }

    setError(null);
    try {
      const [listRes, prodRes, counterRes, partyRes] = await Promise.all([
        fetch(endpoint),
        fetch("/api/products"),
        fetch(isPurchase ? "/api/sales" : "/api/purchases"),
        fetch(partyEndpoint),
      ]);

      const listJson = await listRes.json();
      if (!listRes.ok || !listJson.success) {
        throw new Error(listJson.error || `Failed to load ${plural.toLowerCase()}`);
      }
      const nextList = listJson.data ?? [];
      setRecords(nextList);
      setClientCache(endpoint, nextList);

      if (counterRes && counterRes.ok) {
        const counterJson = await counterRes.json();
        if (counterJson.success && Array.isArray(counterJson.data)) {
          if (isPurchase) {
            setClientCache("/api/sales", counterJson.data);
            setAllSales(counterJson.data as Sale[]);
          } else {
            setClientCache("/api/purchases", counterJson.data);
            setAllPurchases(counterJson.data as Purchase[]);
          }
        }
      }

      if (partyRes.ok) {
        const partyJson = await partyRes.json();
        if (partyJson.success && Array.isArray(partyJson.data)) {
          setParties(partyJson.data);
          setClientCache(partyEndpoint, partyJson.data);
        }
      }

      if (prodRes.ok) {
        const prodJson = await prodRes.json();
        if (prodJson.success && Array.isArray(prodJson.data)) {
          setSuggestions(prodJson.data);
          setClientCache("/api/products", prodJson.data);
        }
      }
    } catch (err) {
      if (!cachedList) {
        setError(err instanceof Error ? err.message : "Failed to load data");
      }
    } finally {
      setLoading(false);
    }
  }, [endpoint, isPurchase, plural]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void fetchData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchData]);

  const uniqueProducts = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const r of records) {
      const key = r.product_name.toLowerCase();
      if (!map.has(key)) map.set(key, r.product_name);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [records]);

  const filteredRecords = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = records.filter((item) => {
      if (activeShop !== "all" && (item.shop || "Shop 1") !== activeShop) {
        return false;
      }
      const partyName = isPurchase
        ? (item as Purchase).buyer_name || ""
        : (item as Sale).customer_name || "";
      if (
        q &&
        !item.product_name.toLowerCase().includes(q) &&
        !partyName.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (
        productFilter !== "all" &&
        item.product_name.toLowerCase() !== productFilter.toLowerCase()
      ) {
        return false;
      }
      if (startDate && item.date < startDate) return false;
      if (endDate && item.date > endDate) return false;
      return true;
    });

    return list.sort((a, b) =>
      sortDir === "desc"
        ? b.date.localeCompare(a.date)
        : a.date.localeCompare(b.date)
    );
  }, [records, activeShop, isPurchase, search, productFilter, startDate, endDate, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedRecords = React.useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredRecords.slice(start, start + PAGE_SIZE);
  }, [filteredRecords, currentPage]);

  const filteredTotals = React.useMemo(() => {
    return filteredRecords.reduce(
      (acc, r) => ({
        amount: roundCurrency(acc.amount + r.total_amount),
        pcs: acc.pcs + r.pcs,
      }),
      { amount: 0, pcs: 0 }
    );
  }, [filteredRecords]);

  const totalPurchasedPcs = React.useMemo(() => {
    const source = isPurchase ? records : allPurchases;
    return source
      .filter((p) => activeShop === "all" || (p.shop || "Shop 1") === activeShop)
      .reduce((sum, p) => sum + (Number(p.pcs) || 0), 0);
  }, [isPurchase, records, allPurchases, activeShop]);

  const totalAllSoldPcs = React.useMemo(() => {
    const source = isPurchase ? allSales : records;
    return source
      .filter((r) => activeShop === "all" || (r.shop || "Shop 1") === activeShop)
      .reduce((sum, r) => sum + (Number(r.pcs) || 0), 0);
  }, [isPurchase, allSales, records, activeShop]);

  const availableBalancePcs = React.useMemo(
    () => totalPurchasedPcs - totalAllSoldPcs,
    [totalPurchasedPcs, totalAllSoldPcs]
  );

  const modalAvailableBalancePcs = React.useMemo(() => {
    if (isPurchase) return 0;
    const shopPurPcs = allPurchases
      .filter((p) => (p.shop || "Shop 1") === itemShop)
      .reduce((sum, p) => sum + (Number(p.pcs) || 0), 0);
    const editingId = editingItem ? (editingItem as Sale).sale_id : null;
    const shopSoldPcs = records
      .filter(
        (r) =>
          (r.shop || "Shop 1") === itemShop &&
          (r as Sale).sale_id !== editingId
      )
      .reduce((sum, r) => sum + (Number(r.pcs) || 0), 0);
    return shopPurPcs - shopSoldPcs;
  }, [isPurchase, allPurchases, records, itemShop, editingItem]);

  function openAddDialog() {
    setEditingItem(null);
    setSelectedParty(null);
    setPartySearch("");
    setPayingNow("");
    setAdvanceConfirmed(false);
    setPaymentMethod("Cash");
    setItemShop(activeShop === "all" ? settings.shops[0] || "Shop 1" : activeShop);
    setTotalAmountInput("0");
    form.reset({
      date: getTodayIST(),
      product_name: "",
      rate: 0,
      pcs: 1,
      notes: "",
    });
    setFormOpen(true);
  }

  function openEditDialog(item: Purchase | Sale) {
    setEditingItem(item);
    const existingPartyName = isPurchase
      ? (item as Purchase).buyer_name || ""
      : (item as Sale).customer_name || "";
    const targetShop = item.shop || "Shop 1";
    const matched = existingPartyName
      ? parties.find(
        (p) =>
          p.name.trim().toLowerCase() ===
          existingPartyName.trim().toLowerCase() &&
          (p.shop || "Shop 1") === targetShop
      ) ?? null
      : null;
    setSelectedParty(matched);
    setPartySearch(existingPartyName);
    const existingPaid = item.paid_amount ?? 0;
    setPayingNow(existingPaid > 0 ? String(existingPaid) : "");
    setAdvanceConfirmed(existingPaid > item.total_amount);
    setPaymentMethod("Cash");
    setItemShop(targetShop);
    const rate = isPurchase
      ? (item as Purchase).purchase_rate
      : (item as Sale).sale_rate;
    setTotalAmountInput(String(item.total_amount));
    form.reset({
      date: item.date,
      product_name: item.product_name,
      rate,
      pcs: item.pcs,
      notes: item.notes,
    });
    setFormOpen(true);
  }

  function handleRateInputChange(safeRate: number) {
    form.setValue("rate", safeRate);
    const pcs = Number(form.getValues("pcs")) || 0;
    setTotalAmountInput(String(roundCurrency(safeRate * pcs)));
  }

  function handlePcsInputChange(raw: string) {
    const cleaned = raw.replace(/\D/g, "");
    const safePcs = cleaned ? Number(cleaned) : 0;
    form.setValue("pcs", safePcs);
    const rate = Number(form.getValues("rate")) || 0;
    if (rate > 0) {
      setTotalAmountInput(String(roundCurrency(rate * safePcs)));
    } else {
      const amt = Number(totalAmountInput) || 0;
      if (amt > 0 && safePcs > 0) {
        form.setValue("rate", roundCurrency(amt / safePcs));
      } else {
        setTotalAmountInput("0");
      }
    }
  }

  function handleTotalAmountInputChange(safeAmt: number, rawFormatted: string) {
    setTotalAmountInput(rawFormatted ? String(safeAmt) : "");
    const pcs = Number(form.getValues("pcs")) || 0;
    if (pcs > 0) {
      form.setValue("rate", roundCurrency(safeAmt / pcs));
    }
  }

  async function onSubmit(values: TradeFormValues) {
    const safeRate = Number.isFinite(values.rate) ? values.rate : 0;
    const safePcs = Number.isFinite(values.pcs) ? values.pcs : 0;
    const resolvedPartyName = selectedParty?.name || partySearch.trim();
    const paidAmt = roundCurrency(Number(payingNow) || 0);
    if (resolvedPartyName && extraAdvanceAmount > 0 && !advanceConfirmed) {
      toast.error(
        "Please confirm whether the extra amount is an Advance Payment or adjust Paying Now."
      );
      return;
    }
    const payload = isPurchase
      ? {
        date: values.date,
        product_name: values.product_name ?? "",
        purchase_rate: safeRate,
        pcs: safePcs,
        notes: values.notes ?? "",
        buyer_name: resolvedPartyName,
        paid_amount: paidAmt,
        shop: itemShop,
        ...(selectedParty ? { buyer_id: selectedParty.party_id } : {}),
        ...(paidAmt > 0 ? { payment_method: paymentMethod } : {}),
      }
      : {
        date: values.date,
        product_name: values.product_name ?? "",
        sale_rate: safeRate,
        pcs: safePcs,
        notes: values.notes ?? "",
        customer_name: resolvedPartyName,
        paid_amount: paidAmt,
        shop: itemShop,
        ...(selectedParty ? { customer_id: selectedParty.party_id } : {}),
        ...(paidAmt > 0 ? { payment_method: paymentMethod } : {}),
      };

    const schema = isPurchase ? purchaseSchema : saleSchema;
    const validation = schema.safeParse(payload);
    if (!validation.success) {
      toast.error(validation.error.issues[0]?.message ?? "Invalid form input");
      return;
    }

    if (!isPurchase && safePcs > modalAvailableBalancePcs) {
      toast.error(
        `Sale quantity (${safePcs} PCS) cannot exceed available balance (${Math.max(
          0,
          modalAvailableBalancePcs
        )} PCS).`
      );
      return;
    }

    const id = editingItem
      ? isPurchase
        ? (editingItem as Purchase).purchase_id
        : (editingItem as Sale).sale_id
      : null;

    const prevRecords = records;
    const tempId = id ?? `temp-${crypto.randomUUID()}`;
    const nowIso = new Date().toISOString();
    const totalAmount = roundCurrency(safeRate * safePcs);

    const advanceAvailable =
      !editingItem && (selectedParty?.balance ?? 0) < 0
        ? Math.abs(selectedParty!.balance)
        : 0;
    const balanceAmt = resolvedPartyName
      ? roundCurrency(Math.max(0, totalAmount - advanceAvailable - paidAmt))
      : 0;

    const optimisticRecord: Purchase | Sale = isPurchase
      ? {
        purchase_id: tempId,
        date: validation.data.date,
        product_name: validation.data.product_name,
        purchase_rate: safeRate,
        pcs: safePcs,
        total_amount: totalAmount,
        notes: validation.data.notes ?? "",
        buyer_name: resolvedPartyName,
        paid_amount: paidAmt,
        balance_amount: balanceAmt,
        shop: itemShop,
        created_at: editingItem?.created_at ?? nowIso,
        updated_at: nowIso,
        is_deleted: false,
      }
      : {
        sale_id: tempId,
        date: validation.data.date,
        product_name: validation.data.product_name,
        sale_rate: safeRate,
        pcs: safePcs,
        total_amount: totalAmount,
        notes: validation.data.notes ?? "",
        customer_name: resolvedPartyName,
        paid_amount: paidAmt,
        balance_amount: balanceAmt,
        shop: itemShop,
        created_at: editingItem?.created_at ?? nowIso,
        updated_at: nowIso,
        is_deleted: false,
      };

    // Optimistically update UI & close modal immediately
    const nextRecords = id
      ? records.map((r) => {
        const rId = isPurchase
          ? (r as Purchase).purchase_id
          : (r as Sale).sale_id;
        return rId === id ? optimisticRecord : r;
      })
      : [optimisticRecord, ...records];

    setRecords(nextRecords);
    setClientCache(endpoint, nextRecords);
    setFormOpen(false);
    toast.success(
      id ? `${singular} updated successfully` : `${singular} added successfully`
    );

    try {
      const res = await fetch(id ? `${endpoint}/${id}` : endpoint, {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validation.data),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Failed to save ${singular.toLowerCase()}`);
      }

      // Update this module's cache with the authoritative server record without wiping other modules
      setRecords((curr) => {
        const updated = curr.map((r) => {
          const rId = isPurchase
            ? (r as Purchase).purchase_id
            : (r as Sale).sale_id;
          return rId === tempId ? json.data : r;
        });
        setClientCache(endpoint, updated);
        return updated;
      });
      invalidateClientCache("/api/products");
      invalidateClientCache("/api/parties");
      void fetchData();
    } catch (err) {
      setRecords(prevRecords);
      setClientCache(endpoint, prevRecords);
      toast.error(err instanceof Error ? err.message : "Failed to save record");
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const id = isPurchase
      ? (deleteTarget as Purchase).purchase_id
      : (deleteTarget as Sale).sale_id;

    const prevRecords = records;
    const nextRecords = records.filter((r) => {
      const rId = isPurchase
        ? (r as Purchase).purchase_id
        : (r as Sale).sale_id;
      return rId !== id;
    });

    setRecords(nextRecords);
    setClientCache(endpoint, nextRecords);
    setDeleteTarget(null);
    toast.success(`${singular} deleted`);

    try {
      const res = await fetch(`${endpoint}/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Failed to delete ${singular.toLowerCase()}`);
      }
      invalidateClientCache("/api/products");
      invalidateClientCache("/api/parties");
      void fetchData();
    } catch (err) {
      setRecords(prevRecords);
      setClientCache(endpoint, prevRecords);
      toast.error(err instanceof Error ? err.message : "Failed to delete");
    }
  }

  function clearFilters() {
    setSearch("");
    setProductFilter("all");
    setStartDate("");
    setEndDate("");
  }

  const hasFilters =
    Boolean(search) ||
    productFilter !== "all" ||
    Boolean(startDate) ||
    Boolean(endDate);

  return (
    <div className="space-y-5">
      {/* Top Action & Summary Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#0F172A]">
            {plural} Management
          </h2>
          <p className="text-xs text-[#64748B]">
            Record and manage daily {plural.toLowerCase()} stored in Google Sheets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={filteredRecords.length === 0}
            onClick={() =>
              isPurchase
                ? exportPurchasesToExcel(
                  filteredRecords as Purchase[],
                  "purchases-export.xlsx",
                  activeSettings.business_name
                )
                : exportSalesToExcel(
                  filteredRecords as Sale[],
                  "sales-export.xlsx",
                  activeSettings.business_name
                )
            }
          >
            <FileSpreadsheet className="h-4 w-4 text-[#16A34A]" />
            Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={filteredRecords.length === 0}
            onClick={() => {
              const branding = {
                businessName: activeSettings.business_name,
                logoUrl: activeSettings.logo_url,
                address: activeSettings.address,
                phones: activeSettings.phones,
              };
              return isPurchase
                ? exportPurchasesToPDF(
                    filteredRecords as Purchase[],
                    "purchases-export.pdf",
                    branding
                  )
                : exportSalesToPDF(
                    filteredRecords as Sale[],
                    "sales-export.pdf",
                    branding
                  );
            }}
          >
            <FileText className="h-4 w-4 text-[#EF4444]" />
            PDF
          </Button>
          <Button size="sm" onClick={openAddDialog}>
            <Plus className="h-4 w-4" />
            Add {singular}
          </Button>
        </div>
      </div>

      {/* Summary Strip */}
      <div
        className={`grid grid-cols-2 gap-3 ${isPurchase ? "sm:grid-cols-3" : "lg:grid-cols-4"
          }`}
      >
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">
            Total {plural} Amount
          </p>
          <p
            className={`mt-1 text-xl font-bold ${isPurchase ? "text-[#2563EB]" : "text-[#16A34A]"
              }`}
          >
            {formatINR(filteredTotals.amount)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">
            Total {isPurchase ? "Purchased" : "Sold"} PCS
          </p>
          <p className="mt-1 text-xl font-bold text-[#0F172A]">
            {formatNumber(filteredTotals.pcs)} PCS
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">
            Balance PCS ({activeShop === "all" ? "All Shops" : activeShop})
          </p>
          <p
            className={`mt-1 text-xl font-bold ${availableBalancePcs >= 0 ? "text-[#0F172A]" : "text-[#EF4444]"
              }`}
          >
            {formatNumber(availableBalancePcs)} PCS
          </p>
        </Card>
        {!isPurchase && (
          <Card className="p-4">
            <p className="text-xs font-medium text-[#64748B]">
              Matching Entries
            </p>
            <p className="mt-1 text-xl font-bold text-[#0F172A]">
              {formatNumber(filteredRecords.length)}
            </p>
          </Card>
        )}
      </div>

      {/* Filters Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by product name..."
              className="pl-9"
            />
          </div>

          <Select value={productFilter} onValueChange={setProductFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Filter by product" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Products</SelectItem>
              {uniqueProducts.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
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

      {/* Data Table */}
      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchData} />
      ) : filteredRecords.length === 0 ? (
        <EmptyState
          title={`No ${plural.toLowerCase()} found`}
          description={
            hasFilters
              ? "Try clearing your filters or adjusting the date range."
              : `Click "Add ${singular}" to record your first ${singular.toLowerCase()} entry.`
          }
          action={
            hasFilters ? (
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear Filters
              </Button>
            ) : (
              <Button size="sm" onClick={openAddDialog}>
                <Plus className="h-4 w-4" />
                Add {singular}
              </Button>
            )
          }
        />
      ) : (
        <Card className="overflow-hidden">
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
                <TableHead>Product Name</TableHead>
                <TableHead>Shop</TableHead>
                <TableHead>{isPurchase ? "Buyer" : "Customer"}</TableHead>
                <TableHead className="text-right">
                  {isPurchase ? "Purchase Rate" : "Sale Rate"}
                </TableHead>
                <TableHead className="text-right">Qty (PCS)</TableHead>
                <TableHead className="text-right">Total Amount</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedRecords.map((item) => {
                const id = isPurchase
                  ? (item as Purchase).purchase_id
                  : (item as Sale).sale_id;
                const rate = isPurchase
                  ? (item as Purchase).purchase_rate
                  : (item as Sale).sale_rate;

                return (
                  <TableRow key={id}>
                    <TableCell className="whitespace-nowrap font-medium">
                      {formatDisplayDate(item.date)}
                    </TableCell>
                    <TableCell className="font-medium text-[#0F172A]">
                      {item.product_name || "-"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant="secondary">{item.shop || "Shop 1"}</Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-[#475569]">
                      {(isPurchase
                        ? (item as Purchase).buyer_name
                        : (item as Sale).customer_name) || "-"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(rate)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <Badge variant="secondary">
                        {formatNumber(item.pcs)} PCS
                      </Badge>
                    </TableCell>
                    <TableCell
                      className={`text-right font-semibold tabular-nums ${isPurchase ? "text-[#2563EB]" : "text-[#16A34A]"
                        }`}
                    >
                      {formatINR(item.total_amount)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-[#475569]">
                      {item.paid_amount > 0 ? formatINR(item.paid_amount) : "-"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {item.balance_amount > 0 ? (
                        <Badge variant="destructive">
                          {formatINR(item.balance_amount)}
                        </Badge>
                      ) : (
                        <span className="text-[#64748B]">₹0.00</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[200px] truncate text-[#64748B]">
                      {item.notes || "-"}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            exportTradeInvoicePDF({
                              mode,
                              record: item,
                              branding: {
                                businessName: activeSettings.business_name,
                                logoUrl: activeSettings.logo_url,
                                address: activeSettings.address,
                                phones: activeSettings.phones,
                              },
                            })
                          }
                          title={isPurchase ? "Download Bill PDF" : "Download Invoice PDF"}
                        >
                          <FileDown className="h-3.5 w-3.5 text-[#2563EB]" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            const partyName = isPurchase
                              ? (item as Purchase).buyer_name || ""
                              : (item as Sale).customer_name || "";
                            const matchedParty = partyName
                              ? parties.find(
                                  (p) =>
                                    p.name.trim().toLowerCase() ===
                                      partyName.trim().toLowerCase() &&
                                    (p.shop || "Shop 1") === (item.shop || "Shop 1")
                                )
                              : undefined;
                            const rate = isPurchase
                              ? (item as Purchase).purchase_rate
                              : (item as Sale).sale_rate;
                            const shopName = item.shop || "Shop 1";
                            const bizName = activeSettings.business_name || shopName;
                            const headerLine =
                              bizName.trim().toLowerCase() === shopName.trim().toLowerCase()
                                ? `*${bizName}*`
                                : `*${bizName}* (${shopName})`;
                            const phonesLine =
                              activeSettings.phones && activeSettings.phones.length > 0
                                ? `Ph: ${activeSettings.phones.join(", ")}`
                                : "";
                            const addrLine = activeSettings.address?.trim()
                              ? `Address: ${activeSettings.address.trim()}`
                              : "";
                            const balAmt = item.balance_amount || 0;
                            const statusLine =
                              balAmt > 0
                                ? `• *Balance Due: ${formatINR(balAmt)}*`
                                : `• *Status: Paid / Settled*`;
                            const msg = [
                              headerLine,
                              `*${isPurchase ? "Purchase Bill" : "Sales Invoice"}* · ${formatDisplayDate(item.date)}`,
                              "",
                              partyName
                                ? `Hello *${partyName}*, here are your ${isPurchase ? "bill" : "invoice"} details:`
                                : `Here are the ${isPurchase ? "bill" : "invoice"} details:`,
                              "",
                              `• Product: ${item.product_name || "-"}`,
                              `• Qty: ${item.pcs} PCS @ ${formatINR(rate)}`,
                              `• Total Amount: ${formatINR(item.total_amount)}`,
                              `• Paid Amount: ${formatINR(item.paid_amount || 0)}`,
                              statusLine,
                              "",
                              "Thank you for your business!",
                              phonesLine,
                              addrLine,
                            ]
                              .filter((line, idx, arr) => {
                                if (line !== "") return true;
                                return idx > 0 && arr[idx - 1] !== "";
                              })
                              .join("\n");
                            window.open(
                              buildWhatsAppShareUrl({
                                phone: matchedParty?.phone,
                                message: msg,
                              }),
                              "_blank",
                              "noopener,noreferrer"
                            );
                          }}
                          title="Share on WhatsApp"
                        >
                          <MessageCircle className="h-3.5 w-3.5 text-[#16A34A]" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEditDialog(item)}
                          title={`Edit ${singular}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteTarget(item)}
                          title={`Delete ${singular}`}
                          className="hover:bg-[#FEF2F2] hover:text-[#EF4444]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          <DataPagination
            page={currentPage}
            totalPages={totalPages}
            totalItems={filteredRecords.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </Card>
      )}

      {/* Add / Edit Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingItem ? `Edit ${singular}` : `Add ${singular}`}
            </DialogTitle>
            <DialogDescription>
              {isPurchase
                ? "Enter purchase details. Total amount is calculated automatically."
                : "Enter sale details. Total amount is calculated automatically."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="trade-date">{singular} Date</Label>
                <Input
                  id="trade-date"
                  type="date"
                  {...form.register("date")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trade-shop">Shop</Label>
                <Select
                  value={itemShop}
                  onValueChange={(v) => {
                    setItemShop(v);
                    setSelectedParty(null);
                  }}
                >
                  <SelectTrigger id="trade-shop">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {settings.shops.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="col-span-2 space-y-1.5 sm:col-span-1">
                <Label htmlFor="trade-product">Product Name</Label>
                <Controller
                  control={form.control}
                  name="product_name"
                  render={({ field }) => (
                    <ProductAutocomplete
                      id="trade-product"
                      value={field.value}
                      onChange={field.onChange}
                      suggestions={suggestions}
                    />
                  )}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="trade-rate" className="text-xs sm:text-sm">
                  {isPurchase ? "Rate (₹)" : "Sale Rate"}
                </Label>
                <CurrencyInput
                  id="trade-rate"
                  placeholder="0"
                  value={Number.isFinite(watchRate) ? watchRate : ""}
                  onValueChange={(num) => handleRateInputChange(num)}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <Label htmlFor="trade-pcs" className="text-xs sm:text-sm">
                    Qty (PCS)
                  </Label>
                  {!isPurchase && (
                    <span className="hidden text-[11px] font-medium text-[#64748B] sm:inline">
                      Bal: {formatNumber(Math.max(0, modalAvailableBalancePcs))}
                    </span>
                  )}
                </div>
                <Input
                  id="trade-pcs"
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={
                    Number.isFinite(watchPcs) && watchPcs > 0
                      ? formatNumber(watchPcs)
                      : ""
                  }
                  onChange={(e) => handlePcsInputChange(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trade-amount" className="text-xs sm:text-sm">
                  Total (₹)
                </Label>
                <CurrencyInput
                  id="trade-amount"
                  placeholder="0"
                  value={totalAmountInput}
                  onValueChange={(num, raw) =>
                    handleTotalAmountInputChange(num, raw)
                  }
                />
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <div ref={partyBoxRef} className="relative space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="trade-party">
                    {isPurchase ? "Buyer" : "Customer"} (Optional - for Due &amp; Payment)
                  </Label>
                  {(selectedParty || partySearch) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedParty(null);
                        setPartySearch("");
                        const existingPaid = editingItem ? editingItem.paid_amount ?? 0 : 0;
                        setPayingNow(existingPaid > 0 ? String(existingPaid) : "");
                        setAdvanceConfirmed(false);
                      }}
                      className="text-[11px] font-medium text-[#EF4444] hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <Input
                  id="trade-party"
                  value={partySearch}
                  placeholder={`Search ${isPurchase ? "buyer" : "customer"} by name or phone...`}
                  autoComplete="off"
                  onFocus={() => setPartyDropdownOpen(true)}
                  onChange={(e) => {
                    setPartySearch(e.target.value);
                    setSelectedParty(null);
                    setPartyDropdownOpen(true);
                  }}
                />
                {partyDropdownOpen && filteredParties.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-44 overflow-y-auto rounded-lg border border-[#E2E8F0] bg-white p-1 shadow-md">
                    {filteredParties.map((c) => (
                      <button
                        key={c.party_id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setSelectedParty(c);
                          setPartySearch(c.name);
                          setPartyDropdownOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-[#F1F5F9] cursor-pointer"
                      >
                        <div>
                          <p className="font-medium text-[#0F172A]">{c.name}</p>
                          {c.phone && (
                            <p className="text-[11px] text-[#64748B]">{c.phone}</p>
                          )}
                        </div>
                        <span
                          className={`font-semibold tabular-nums ${c.balance > 0 ? "text-[#EF4444]" : "text-[#16A34A]"
                            }`}
                        >
                          {c.balance < 0
                            ? `Advance: ${formatINR(Math.abs(c.balance))}`
                            : `Due: ${formatINR(c.balance)}`}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {partySearch.trim().length > 0 && (
                <div className="space-y-3 border-t border-[#E2E8F0] pt-3">
                  {!editingItem ? (
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-md bg-white p-2 border border-[#E2E8F0]">
                        <p className="text-[#64748B]">
                          {partyPrevBalance < 0 ? "Previous Advance" : "Previous Due"}
                        </p>
                        <p
                          className={`mt-0.5 font-semibold tabular-nums ${
                            partyPrevBalance < 0 ? "text-[#16A34A]" : "text-[#EF4444]"
                          }`}
                        >
                          {formatINR(Math.abs(partyPrevBalance))}
                        </p>
                      </div>
                      <div className="rounded-md bg-white p-2 border border-[#E2E8F0]">
                        <p className="text-[#64748B]">
                          New {isPurchase ? "Purchase" : "Sale"}
                        </p>
                        <p className="mt-0.5 font-semibold text-[#2563EB] tabular-nums">
                          {formatINR(liveTotal)}
                        </p>
                      </div>
                      <div className="rounded-md bg-white p-2 border border-[#E2E8F0]">
                        <p className="text-[#64748B]">Total Payable</p>
                        <p className="mt-0.5 font-bold text-[#0F172A] tabular-nums">
                          {formatINR(totalPayable)}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-md bg-white p-2 border border-[#E2E8F0]">
                        <p className="text-[#64748B]">Bill Amount</p>
                        <p className="mt-0.5 font-semibold text-[#2563EB] tabular-nums">
                          {formatINR(liveTotal)}
                        </p>
                      </div>
                      <div className="rounded-md bg-white p-2 border border-[#E2E8F0]">
                        <p className="text-[#64748B]">Paid</p>
                        <p className="mt-0.5 font-semibold text-[#16A34A] tabular-nums">
                          {formatINR(roundCurrency(Number(payingNow) || 0))}
                        </p>
                      </div>
                      <div className="rounded-md bg-white p-2 border border-[#E2E8F0]">
                        <p className="text-[#64748B]">Bill Balance</p>
                        <p className="mt-0.5 font-bold text-[#0F172A] tabular-nums">
                          {formatINR(
                            roundCurrency(
                              Math.max(0, liveTotal - (Number(payingNow) || 0))
                            )
                          )}
                        </p>
                      </div>
                    </div>
                  )}

                  {!selectedParty && !editingItem && (
                    <p className="text-[11px] font-medium text-[#2563EB]">
                      New {isPurchase ? "buyer" : "customer"} &ldquo;
                      {partySearch.trim()}&rdquo; will be added automatically to{" "}
                      {isPurchase ? "Buyers" : "Customers"} ({itemShop}).
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="paying-now">
                        {editingItem ? "Paid Amount (₹)" : "Paying Now (₹)"}
                      </Label>
                      <CurrencyInput
                        id="paying-now"
                        value={payingNow}
                        onValueChange={(num, raw) =>
                          setPayingNow(raw ? String(num) : "")
                        }
                        placeholder="0"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Payment Method</Label>
                      <Select
                        value={paymentMethod}
                        onValueChange={setPaymentMethod}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PAYMENT_METHODS.map((pm) => (
                            <SelectItem key={pm} value={pm}>
                              {pm}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {extraAdvanceAmount > 0 && !advanceConfirmed && (
                    <div className="rounded-md border border-[#FCD34D] bg-[#FFFBEB] p-3 text-xs space-y-2">
                      <p className="font-medium text-[#92400E]">
                        Paying extra{" "}
                        <span className="font-bold tabular-nums">
                          {formatINR(extraAdvanceAmount)}
                        </span>{" "}
                        above the payable amount. Are you paying this extra amount
                        as an Advance Payment?
                      </p>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          className="h-7 px-3 text-xs"
                          onClick={() => setAdvanceConfirmed(true)}
                        >
                          Yes, Advance Payment
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-3 text-xs bg-white"
                          onClick={() => {
                            setAdvanceConfirmed(false);
                            setPayingNow(totalPayable > 0 ? String(totalPayable) : "");
                          }}
                        >
                          No
                        </Button>
                      </div>
                    </div>
                  )}

                  {extraAdvanceAmount > 0 && advanceConfirmed && (
                    <div className="flex items-center justify-between rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-xs">
                      <div>
                        <span className="font-medium text-[#166534]">
                          Advance Payment (Extra)
                        </span>
                        <p className="text-[11px] text-[#15803D]">
                          Calculated extra above payable ({formatINR(totalPayable)})
                        </p>
                      </div>
                      <span className="text-sm font-bold text-[#16A34A] tabular-nums">
                        {formatINR(extraAdvanceAmount)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between rounded-md bg-white px-3 py-2 border border-[#E2E8F0] text-xs">
                    <span className="font-medium text-[#64748B]">
                      {netRemainingBalance < 0
                        ? "Advance Balance"
                        : editingItem
                          ? "Remaining Bill Balance"
                          : "New Remaining Balance"}
                    </span>
                    <span
                      className={`text-sm font-bold tabular-nums ${
                        netRemainingBalance > 0 ? "text-[#EF4444]" : "text-[#16A34A]"
                      }`}
                    >
                      {netRemainingBalance < 0
                        ? formatINR(Math.abs(netRemainingBalance))
                        : formatINR(Math.max(0, netRemainingBalance))}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="trade-notes">Notes (Optional)</Label>
              <Input
                id="trade-notes"
                placeholder="Any additional details..."
                {...form.register("notes")}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">
                {editingItem ? `Update ${singular}` : `Save ${singular}`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <DeleteConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete ${singular}`}
        description={`Are you sure you want to delete "${deleteTarget?.product_name}" (${formatDisplayDate(deleteTarget?.date ?? "")})?`}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
