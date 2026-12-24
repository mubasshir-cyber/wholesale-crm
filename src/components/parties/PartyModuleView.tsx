"use client";

import React from "react";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  IndianRupee,
  FilePlus2,
  BookOpen,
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
import { DeleteConfirmDialog } from "@/components/forms/DeleteConfirmDialog";
import { DataPagination } from "@/components/tables/DataPagination";
import { formatDisplayDate, getTodayIST } from "@/lib/date-utils";
import { formatINR, formatNumber, roundCurrency } from "@/lib/utils";
import {
  getClientCache,
  invalidateClientCache,
  setClientCache,
} from "@/lib/client-cache";
import { useAppSettings } from "@/components/layout/SettingsContext";
import {
  buildWhatsAppShareUrl,
  exportPartyLedgerPDF,
  exportPaymentReceiptPDF,
} from "@/lib/exports/export-utils";
import { PAYMENT_METHODS } from "@/config/constants";
import { partyLedgerSchema, partySchema } from "@/lib/validations/party";
import type {
  PartyEntryType,
  PartyLedgerEntry,
  PartyType,
  PartyWithBalance,
} from "@/types/party";

const COUNTRY_CODES = ["+91", "+971", "+1", "+44", "+65", "+966"] as const;

function parsePhoneParts(raw: string): { code: string; digits: string } {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { code: "+91", digits: "" };
  const match = trimmed.match(/^(\+\d{1,4})\s*(\d*)$/);
  if (match) {
    return { code: match[1], digits: match[2].slice(0, 10) };
  }
  return { code: "+91", digits: trimmed.replace(/\D/g, "").slice(0, 10) };
}

const PAGE_SIZE = 10;

export function PartyModuleView({ partyType }: { partyType: PartyType }) {
  const { settings, activeSettings, activeShop } = useAppSettings();
  const isCustomer = partyType === "customer";
  const singular = isCustomer ? "Customer" : "Buyer";
  const plural = isCustomer ? "Customers" : "Buyers";
  const balanceLabel = isCustomer ? "Balance Receivable" : "Balance Payable";
  const cacheKey = `/api/parties?type=${partyType}`;

  const [parties, setParties] = React.useState<PartyWithBalance[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [search, setSearch] = React.useState("");
  const [balanceFilter, setBalanceFilter] = React.useState<
    "all" | "pending" | "advance" | "settled"
  >("all");
  const [page, setPage] = React.useState(1);

  // Party Add/Edit modal
  const [partyModalOpen, setPartyModalOpen] = React.useState(false);
  const [editingParty, setEditingParty] =
    React.useState<PartyWithBalance | null>(null);
  const [partyName, setPartyName] = React.useState("");
  const [partyShop, setPartyShop] = React.useState("Shop 1");
  const [partyCountryCode, setPartyCountryCode] = React.useState("+91");
  const [partyPhone, setPartyPhone] = React.useState("");
  const [partyAddress, setPartyAddress] = React.useState("");
  const [partyOpening, setPartyOpening] = React.useState("0");
  const [partyNotes, setPartyNotes] = React.useState("");
  const [savingParty, setSavingParty] = React.useState(false);

  // Delete Party
  const [deletePartyTarget, setDeletePartyTarget] =
    React.useState<PartyWithBalance | null>(null);
  const [deletingParty, setDeletingParty] = React.useState(false);

  // Ledger Entry Add/Edit modal (Bill or Payment)
  const [entryModalOpen, setEntryModalOpen] = React.useState(false);
  const [entryParty, setEntryParty] =
    React.useState<PartyWithBalance | null>(null);
  const [editingEntry, setEditingEntry] =
    React.useState<PartyLedgerEntry | null>(null);
  const [entryType, setEntryType] = React.useState<PartyEntryType>("payment");
  const [entryDate, setEntryDate] = React.useState("");
  const [entryDesc, setEntryDesc] = React.useState("");
  const [entryAmount, setEntryAmount] = React.useState("");
  const [entryPaidAmount, setEntryPaidAmount] = React.useState("");
  const [entryAdvanceConfirmed, setEntryAdvanceConfirmed] = React.useState(false);
  const [entryMethod, setEntryMethod] = React.useState("Cash");
  const [entryNotes, setEntryNotes] = React.useState("");
  const [savingEntry, setSavingEntry] = React.useState(false);

  // Ledger History modal
  const [ledgerParty, setLedgerParty] =
    React.useState<PartyWithBalance | null>(null);
  const [ledgerRows, setLedgerRows] = React.useState<PartyLedgerEntry[]>([]);
  const [loadingLedger, setLoadingLedger] = React.useState(false);
  const [deleteEntryTarget, setDeleteEntryTarget] =
    React.useState<PartyLedgerEntry | null>(null);
  const [deletingEntry, setDeletingEntry] = React.useState(false);

  const fetchParties = React.useCallback(async () => {
    const cached = getClientCache<PartyWithBalance[]>(cacheKey);
    if (cached) {
      setParties(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await fetch(cacheKey);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Failed to load ${plural.toLowerCase()}`);
      }
      const next = json.data ?? [];
      setParties(next);
      setClientCache(cacheKey, next);
    } catch (err) {
      if (!cached) {
        setError(err instanceof Error ? err.message : "Failed to load data");
      }
    } finally {
      setLoading(false);
    }
  }, [cacheKey, plural]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void fetchParties();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchParties]);

  const fetchPartyLedger = React.useCallback(
    async (party: PartyWithBalance) => {
      setLoadingLedger(true);
      try {
        const res = await fetch(
          `/api/party-ledger?partyType=${partyType}&partyId=${party.party_id}`
        );
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || "Failed to load ledger");
        }
        setLedgerRows(json.data ?? []);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to load ledger"
        );
      } finally {
        setLoadingLedger(false);
      }
    },
    [partyType]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return parties.filter((p) => {
      if (activeShop !== "all" && (p.shop || "Shop 1") !== activeShop) {
        return false;
      }
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.phone.toLowerCase().includes(q) &&
        !p.address.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (balanceFilter === "pending" && p.balance <= 0) return false;
      if (balanceFilter === "advance" && p.balance >= 0) return false;
      if (balanceFilter === "settled" && p.balance !== 0) return false;
      return true;
    });
  }, [parties, activeShop, search, balanceFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = React.useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, currentPage]);

  const summary = React.useMemo(() => {
    return filtered.reduce(
      (acc, p) => ({
        billed: roundCurrency(acc.billed + p.total_billed),
        paid: roundCurrency(acc.paid + p.total_paid),
        balance: roundCurrency(acc.balance + p.balance),
      }),
      { billed: 0, paid: 0, balance: 0 }
    );
  }, [filtered]);

  function openAddParty() {
    setEditingParty(null);
    setPartyName("");
    setPartyShop(activeShop !== "all" ? activeShop : settings.shops[0] || "Shop 1");
    setPartyCountryCode("+91");
    setPartyPhone("");
    setPartyAddress("");
    setPartyOpening("0");
    setPartyNotes("");
    setPartyModalOpen(true);
  }

  function openEditParty(p: PartyWithBalance) {
    setEditingParty(p);
    setPartyName(p.name);
    setPartyShop(p.shop || settings.shops[0] || "Shop 1");
    const parts = parsePhoneParts(p.phone);
    setPartyCountryCode(parts.code);
    setPartyPhone(parts.digits);
    setPartyAddress(p.address);
    setPartyOpening(String(p.opening_balance));
    setPartyNotes(p.notes);
    setPartyModalOpen(true);
  }

  async function handleSaveParty(e: React.FormEvent) {
    e.preventDefault();
    const digitsOnly = partyPhone.replace(/\D/g, "");
    if (digitsOnly.length > 0 && digitsOnly.length !== 10) {
      toast.error("Mobile number must be exactly 10 digits");
      return;
    }
    if (digitsOnly) {
      const duplicate = parties.find((p) => {
        if (editingParty && p.party_id === editingParty.party_id) return false;
        const pDigits = p.phone.replace(/\D/g, "");
        return (pDigits.length >= 10 ? pDigits.slice(-10) : pDigits) === digitsOnly;
      });
      if (duplicate) {
        toast.error(
          `A ${singular.toLowerCase()} with this mobile number already exists (${duplicate.name}).`
        );
        return;
      }
    }
    const formattedPhone = digitsOnly ? `${partyCountryCode} ${digitsOnly}` : "";

    const parsed = partySchema.safeParse({
      party_type: partyType,
      name: partyName,
      phone: formattedPhone,
      address: partyAddress,
      opening_balance: partyOpening,
      notes: partyNotes,
      shop: partyShop || settings.shops[0] || "Shop 1",
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }

    setSavingParty(true);
    try {
      const id = editingParty?.party_id;
      const res = await fetch(id ? `/api/parties/${id}` : "/api/parties", {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Failed to save ${singular.toLowerCase()}`);
      }
      toast.success(id ? `${singular} updated` : `${singular} added`);
      invalidateClientCache("/api/parties");
      setPartyModalOpen(false);
      await fetchParties();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSavingParty(false);
    }
  }

  async function handleDeleteParty() {
    if (!deletePartyTarget) return;
    setDeletingParty(true);
    try {
      const res = await fetch(
        `/api/parties/${deletePartyTarget.party_id}?type=${partyType}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete");
      }
      toast.success(`${singular} deleted`);
      invalidateClientCache("/api/parties");
      setDeletePartyTarget(null);
      await fetchParties();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete");
    } finally {
      setDeletingParty(false);
    }
  }

  function openAddEntry(party: PartyWithBalance, type: PartyEntryType) {
    setEditingEntry(null);
    setEntryParty(party);
    setEntryType(type);
    setEntryDate(getTodayIST());
    setEntryDesc(
      type === "payment"
        ? isCustomer
          ? "Payment Received"
          : "Payment Paid"
        : isCustomer
          ? "Sales Bill"
          : "Purchase Bill"
    );
    setEntryAmount("");
    setEntryPaidAmount("");
    setEntryAdvanceConfirmed(false);
    setEntryMethod("Cash");
    setEntryNotes("");
    setEntryModalOpen(true);
  }

  function openEditEntry(entry: PartyLedgerEntry, party: PartyWithBalance) {
    setEditingEntry(entry);
    setEntryParty(party);
    setEntryType(entry.entry_type);
    setEntryDate(entry.date);
    setEntryDesc(entry.description);
    setEntryAmount(String(entry.amount));
    setEntryPaidAmount(String(entry.paid_amount ?? 0));
    setEntryAdvanceConfirmed(false);
    setEntryMethod(entry.payment_method || "Cash");
    setEntryNotes(entry.notes);
    setEntryModalOpen(true);
  }

  const entryPayableTarget = React.useMemo(() => {
    if (!entryParty) return 0;
    if (editingEntry) {
      return entryType === "bill"
        ? Math.max(0, roundCurrency(Number(entryAmount) || 0))
        : Math.max(0, roundCurrency(entryParty.balance + (editingEntry.amount ?? 0)));
    }
    const billNum = entryType === "bill" ? roundCurrency(Number(entryAmount) || 0) : 0;
    return Math.max(0, roundCurrency((entryParty.balance ?? 0) + billNum));
  }, [entryParty, editingEntry, entryType, entryAmount]);

  const entryPaidNum =
    entryType === "payment"
      ? roundCurrency(Number(entryAmount) || 0)
      : roundCurrency(Number(entryPaidAmount) || 0);

  const entryExtraAdvance =
    entryPaidNum > entryPayableTarget
      ? roundCurrency(entryPaidNum - entryPayableTarget)
      : 0;

  React.useEffect(() => {
    if (entryExtraAdvance <= 0 && entryAdvanceConfirmed) {
      setEntryAdvanceConfirmed(false);
    }
  }, [entryExtraAdvance, entryAdvanceConfirmed]);

  async function handleSaveEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!entryParty) return;
    if (entryExtraAdvance > 0 && !entryAdvanceConfirmed) {
      toast.error(
        "Please confirm whether the extra amount is an Advance Payment or adjust the paid amount."
      );
      return;
    }
    const parsed = partyLedgerSchema.safeParse({
      party_type: partyType,
      party_id: entryParty.party_id,
      date: entryDate,
      entry_type: entryType,
      description: entryDesc,
      amount: entryAmount,
      paid_amount: entryType === "bill" ? entryPaidAmount : 0,
      payment_method: entryMethod,
      notes: entryNotes,
      shop: entryParty.shop || "Shop 1",
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid entry");
      return;
    }
    if (parsed.data.amount === 0 && parsed.data.paid_amount === 0) {
      toast.error("Please enter an amount greater than 0");
      return;
    }

    setSavingEntry(true);
    try {
      const id = editingEntry?.ledger_id;
      const res = await fetch(
        id ? `/api/party-ledger/${id}` : "/api/party-ledger",
        {
          method: id ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save entry");
      }
      toast.success(
        id
          ? "Entry updated"
          : entryType === "payment"
            ? "Payment recorded"
            : "Bill added"
      );
      invalidateClientCache("/api/parties");
      setEntryModalOpen(false);
      await fetchParties();
      if (ledgerParty && ledgerParty.party_id === entryParty.party_id) {
        await fetchPartyLedger(entryParty);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSavingEntry(false);
    }
  }

  async function handleDeleteEntry() {
    if (!deleteEntryTarget || !ledgerParty) return;
    setDeletingEntry(true);
    try {
      const res = await fetch(
        `/api/party-ledger/${deleteEntryTarget.ledger_id}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete entry");
      }
      toast.success("Ledger entry deleted");
      invalidateClientCache("/api/parties");
      setDeleteEntryTarget(null);
      await fetchParties();
      await fetchPartyLedger(ledgerParty);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete");
    } finally {
      setDeletingEntry(false);
    }
  }

  function openLedger(party: PartyWithBalance) {
    setLedgerParty(party);
    setLedgerRows([]);
    void fetchPartyLedger(party);
  }

  // Chronological running balance for ledger modal
  const ledgerWithBalance = React.useMemo(() => {
    if (!ledgerParty) return [];
    const asc = [...ledgerRows].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.created_at.localeCompare(b.created_at);
    });
    let bal = ledgerParty.opening_balance;
    const computed = asc.map((row) => {
      const prevDue = bal;
      const billAmt = row.entry_type === "bill" ? row.amount : 0;
      const paidAmt =
        row.entry_type === "payment" ? row.amount : row.paid_amount ?? 0;
      bal = roundCurrency(prevDue + billAmt - paidAmt);
      return {
        ...row,
        prevDue,
        billAmt,
        paidAmt,
        runningBalance: bal,
      };
    });
    return computed.reverse();
  }, [ledgerRows, ledgerParty]);

  const hasFilters = Boolean(search) || balanceFilter !== "all";

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#0F172A]">
            {plural} Management
          </h2>
          <p className="text-xs text-[#64748B]">
            Track {plural.toLowerCase()}, bills, payments, and pending balances.
          </p>
        </div>

        <Button size="sm" onClick={openAddParty}>
          <Plus className="h-4 w-4" />
          Add {singular}
        </Button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Total {plural}</p>
          <p className="mt-1 text-lg sm:text-xl font-bold text-[#0F172A] tabular-nums">
            {formatNumber(filtered.length)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Total Billed</p>
          <p className="mt-1 text-lg sm:text-xl font-bold text-[#2563EB] tabular-nums">
            {formatINR(summary.billed)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Total Paid</p>
          <p className="mt-1 text-lg sm:text-xl font-bold text-[#16A34A] tabular-nums">
            {formatINR(summary.paid)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">
            {summary.balance < 0 ? "Advance Balance" : balanceLabel}
          </p>
          <p
            className={`mt-1 text-lg sm:text-xl font-bold tabular-nums ${
              summary.balance > 0
                ? "text-[#EF4444]"
                : summary.balance < 0
                  ? "text-[#16A34A]"
                  : "text-[#0F172A]"
            }`}
          >
            {summary.balance < 0
              ? formatINR(Math.abs(summary.balance))
              : formatINR(summary.balance)}
          </p>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${singular.toLowerCase()} name, phone, or address...`}
              className="pl-9"
            />
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={balanceFilter}
              onValueChange={(v) =>
                setBalanceFilter(v as "all" | "pending" | "advance" | "settled")
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="All Balances" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All {plural}</SelectItem>
                <SelectItem value="pending">With Balance Due</SelectItem>
                <SelectItem value="advance">With Advance</SelectItem>
                <SelectItem value="settled">Settled (₹0)</SelectItem>
              </SelectContent>
            </Select>
            {hasFilters && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setSearch("");
                  setBalanceFilter("all");
                }}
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
        <ErrorState message={error} onRetry={fetchParties} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={`No ${plural.toLowerCase()} found`}
          description={
            hasFilters
              ? "Try clearing your search or balance filter."
              : `Click "Add ${singular}" to start tracking bills, payments, and balances.`
          }
          action={
            <Button size="sm" onClick={openAddParty}>
              <Plus className="h-4 w-4" />
              Add {singular}
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{singular} Name</TableHead>
                <TableHead>Shop</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead className="text-right">Opening</TableHead>
                <TableHead className="text-right">Billed</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead className="text-right">Quick Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.map((p) => (
                <TableRow key={p.party_id}>
                  <TableCell>
                    <button
                      type="button"
                      onClick={() => openLedger(p)}
                      className="text-left font-semibold text-[#0F172A] hover:text-[#2563EB] cursor-pointer"
                    >
                      {p.name}
                    </button>
                    {p.address && (
                      <p className="text-xs text-[#64748B] truncate max-w-[180px]">
                        {p.address}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Badge variant="secondary">{p.shop || "Shop 1"}</Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-[#475569]">
                    {p.phone || "-"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-[#64748B]">
                    {formatINR(p.opening_balance)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-[#2563EB] font-medium">
                    {formatINR(p.total_billed)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-[#16A34A] font-medium">
                    {formatINR(p.total_paid)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <Badge
                      variant={
                        p.balance > 0
                          ? "destructive"
                          : p.balance < 0
                            ? "sales"
                            : "secondary"
                      }
                    >
                      {p.balance < 0
                        ? `Advance: ${formatINR(Math.abs(p.balance))}`
                        : formatINR(p.balance)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openAddEntry(p, "payment")}
                        className="h-7 px-2 text-xs text-[#16A34A] border-[#BBF7D0] hover:bg-[#F0FDF4]"
                      >
                        <IndianRupee className="h-3 w-3" />
                        Pay
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openAddEntry(p, "bill")}
                        className="h-7 px-2 text-xs"
                      >
                        <FilePlus2 className="h-3 w-3" />
                        Bill
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          const shopName = p.shop || "Shop 1";
                          const shopProf = settings.shop_profiles?.[shopName];
                          const bizName =
                            shopProf?.business_name?.trim() ||
                            activeSettings.business_name ||
                            shopName;
                          const headerLine =
                            bizName.trim().toLowerCase() === shopName.trim().toLowerCase()
                              ? `*${bizName}*`
                              : `*${bizName}* (${shopName})`;
                          const shopPhones =
                            shopProf?.phones && shopProf.phones.length > 0
                              ? shopProf.phones
                              : settings.phones ?? [];
                          const shopAddr =
                            shopProf?.address?.trim() || settings.address?.trim() || "";
                          const balText =
                            p.balance < 0
                              ? `• *Advance Balance: ${formatINR(Math.abs(p.balance))}*`
                              : p.balance > 0
                                ? `• *Balance Due: ${formatINR(p.balance)}*`
                                : "• *Status: Settled (₹0.00)*";
                          const reminderLine =
                            isCustomer && p.balance > 0
                              ? "Kindly clear the pending balance at your earliest convenience."
                              : "";
                          const msg = [
                            headerLine,
                            `Hello *${p.name}*, here is your account summary:`,
                            "",
                            `• Total Billed: ${formatINR(p.total_billed)}`,
                            `• Total Paid: ${formatINR(p.total_paid)}`,
                            balText,
                            "",
                            reminderLine,
                            "Thank you!",
                            shopPhones.length > 0 ? `Ph: ${shopPhones.join(", ")}` : "",
                            shopAddr ? `Address: ${shopAddr}` : "",
                          ]
                            .filter((line) => line !== undefined)
                            .filter((line, idx, arr) => {
                              if (line === "") return idx > 0 && arr[idx - 1] !== "";
                              return true;
                            })
                            .join("\n");
                          window.open(
                            buildWhatsAppShareUrl({
                              phone: p.phone,
                              message: msg,
                            }),
                            "_blank",
                            "noopener,noreferrer"
                          );
                        }}
                        title="Send Summary on WhatsApp"
                      >
                        <MessageCircle className="h-3.5 w-3.5 text-[#16A34A]" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openLedger(p)}
                        title="View Ledger"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditParty(p)}
                        title={`Edit ${singular}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeletePartyTarget(p)}
                        title={`Delete ${singular}`}
                        className="hover:bg-[#FEF2F2] hover:text-[#EF4444]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <DataPagination
            page={currentPage}
            totalPages={totalPages}
            totalItems={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </Card>
      )}

      {/* Add / Edit Party Dialog */}
      <Dialog open={partyModalOpen} onOpenChange={setPartyModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingParty ? `Edit ${singular}` : `Add ${singular}`}
            </DialogTitle>
            <DialogDescription>
              Save {singular.toLowerCase()} details and opening balance.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveParty} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="party-name">{singular} Name</Label>
                <Input
                  id="party-name"
                  value={partyName}
                  onChange={(e) => setPartyName(e.target.value)}
                  placeholder={`e.g. ${isCustomer ? "Fashion Point" : "Surat Textile Mill"}`}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label>Shop</Label>
                <Select value={partyShop} onValueChange={setPartyShop}>
                  <SelectTrigger>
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
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="party-phone">Mobile Number (Optional)</Label>
                <div className="flex gap-2">
                  <Select
                    value={partyCountryCode}
                    onValueChange={setPartyCountryCode}
                  >
                    <SelectTrigger className="w-24 shrink-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {COUNTRY_CODES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    id="party-phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={partyPhone}
                    onChange={(e) =>
                      setPartyPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                    }
                    placeholder="10-digit mobile"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="party-opening">Opening Balance (₹)</Label>
                <CurrencyInput
                  id="party-opening"
                  placeholder="0"
                  value={partyOpening}
                  onValueChange={(num, raw) =>
                    setPartyOpening(raw ? String(num) : "")
                  }
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="party-address">Address / City (Optional)</Label>
              <Input
                id="party-address"
                value={partyAddress}
                onChange={(e) => setPartyAddress(e.target.value)}
                placeholder="e.g. Bandra West, Mumbai"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="party-notes">Notes (Optional)</Label>
              <Input
                id="party-notes"
                value={partyNotes}
                onChange={(e) => setPartyNotes(e.target.value)}
                placeholder="Any notes..."
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPartyModalOpen(false)}
                disabled={savingParty}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingParty}>
                {savingParty
                  ? "Saving..."
                  : editingParty
                    ? `Update ${singular}`
                    : `Save ${singular}`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Record Payment / Add Bill Dialog */}
      <Dialog open={entryModalOpen} onOpenChange={setEntryModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingEntry
                ? "Edit Entry"
                : entryType === "payment"
                  ? `Record Payment (${entryParty?.name})`
                  : `Add Bill (${entryParty?.name})`}
            </DialogTitle>
            <DialogDescription>
              {(entryParty?.balance ?? 0) < 0
                ? `Current Advance: ${formatINR(Math.abs(entryParty?.balance ?? 0))}`
                : `Current Balance: ${formatINR(entryParty?.balance ?? 0)}`}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEntry} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="entry-date">Date</Label>
                <Input
                  id="entry-date"
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Entry Type</Label>
                <Select
                  value={entryType}
                  onValueChange={(v) => setEntryType(v as PartyEntryType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="payment">Payment (Paid)</SelectItem>
                    <SelectItem value="bill">Bill (Due +)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="entry-amount">
                  {entryType === "bill" ? "Bill Amount (₹)" : "Paid Amount (₹)"}
                </Label>
                <CurrencyInput
                  id="entry-amount"
                  placeholder="0"
                  value={entryAmount}
                  onValueChange={(num, raw) =>
                    setEntryAmount(raw ? String(num) : "")
                  }
                  required
                />
              </div>

              {entryType === "bill" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="entry-paid">Paid Now (₹ Optional)</Label>
                  <CurrencyInput
                    id="entry-paid"
                    placeholder="0"
                    value={entryPaidAmount}
                    onValueChange={(num, raw) =>
                      setEntryPaidAmount(raw ? String(num) : "")
                    }
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label>Payment Method</Label>
                  <Select value={entryMethod} onValueChange={setEntryMethod}>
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
              )}
            </div>

            {entryType === "bill" && (
              <div className="space-y-1.5">
                <Label>Payment Method (if paid)</Label>
                <Select value={entryMethod} onValueChange={setEntryMethod}>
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
            )}

            {entryExtraAdvance > 0 && !entryAdvanceConfirmed && (
              <div className="rounded-md border border-[#FCD34D] bg-[#FFFBEB] p-3 text-xs space-y-2">
                <p className="font-medium text-[#92400E]">
                  Paying extra{" "}
                  <span className="font-bold tabular-nums">
                    {formatINR(entryExtraAdvance)}
                  </span>{" "}
                  above the payable amount. Are you paying this extra amount as an
                  Advance Payment?
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 px-3 text-xs"
                    onClick={() => setEntryAdvanceConfirmed(true)}
                  >
                    Yes, Advance Payment
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-3 text-xs bg-white"
                    onClick={() => {
                      setEntryAdvanceConfirmed(false);
                      const resetVal =
                        entryPayableTarget > 0 ? String(entryPayableTarget) : "";
                      if (entryType === "payment") {
                        setEntryAmount(resetVal);
                      } else {
                        setEntryPaidAmount(resetVal);
                      }
                    }}
                  >
                    No
                  </Button>
                </div>
              </div>
            )}

            {entryExtraAdvance > 0 && entryAdvanceConfirmed && (
              <div className="flex items-center justify-between rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-xs">
                <div>
                  <span className="font-medium text-[#166534]">
                    Advance Payment (Extra)
                  </span>
                  <p className="text-[11px] text-[#15803D]">
                    Calculated extra above payable ({formatINR(entryPayableTarget)})
                  </p>
                </div>
                <span className="text-sm font-bold text-[#16A34A] tabular-nums">
                  {formatINR(entryExtraAdvance)}
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="entry-desc">Description</Label>
              <Input
                id="entry-desc"
                value={entryDesc}
                onChange={(e) => setEntryDesc(e.target.value)}
                placeholder="e.g. Part payment via UPI"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="entry-notes">Notes (Optional)</Label>
              <Input
                id="entry-notes"
                value={entryNotes}
                onChange={(e) => setEntryNotes(e.target.value)}
                placeholder="Reference number or notes..."
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEntryModalOpen(false)}
                disabled={savingEntry}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingEntry}>
                {savingEntry ? "Saving..." : "Save Entry"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Ledger History Dialog */}
      <Dialog
        open={Boolean(ledgerParty)}
        onOpenChange={(open) => !open && setLedgerParty(null)}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{ledgerParty?.name} - Payment Ledger</DialogTitle>
            <DialogDescription>
              Opening: {formatINR(ledgerParty?.opening_balance ?? 0)} · Billed:{" "}
              {formatINR(ledgerParty?.total_billed ?? 0)} · Paid:{" "}
              {formatINR(ledgerParty?.total_paid ?? 0)} ·{" "}
              {(ledgerParty?.balance ?? 0) < 0 ? "Advance" : "Balance"}:{" "}
              <strong
                className={
                  (ledgerParty?.balance ?? 0) < 0 ? "text-[#16A34A]" : ""
                }
              >
                {formatINR(Math.abs(ledgerParty?.balance ?? 0))}
              </strong>
            </DialogDescription>
          </DialogHeader>

          {ledgerParty && (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() => openAddEntry(ledgerParty, "payment")}
              >
                <IndianRupee className="h-3.5 w-3.5" />
                Record Payment
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => openAddEntry(ledgerParty, "bill")}
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                Add Bill
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={ledgerWithBalance.length === 0}
                onClick={() => {
                  const shopName = ledgerParty.shop || "Shop 1";
                  const shopProf = settings.shop_profiles?.[shopName];
                  void exportPartyLedgerPDF({
                    party: ledgerParty,
                    rows: [...ledgerWithBalance].reverse(),
                    branding: {
                      businessName:
                        shopProf?.business_name?.trim() ||
                        activeSettings.business_name,
                      logoUrl:
                        shopProf?.logo_url?.trim() || activeSettings.logo_url,
                      address:
                        shopProf?.address?.trim() || activeSettings.address,
                      phones:
                        shopProf?.phones && shopProf.phones.length > 0
                          ? shopProf.phones
                          : activeSettings.phones,
                    },
                  });
                }}
              >
                <FileText className="h-3.5 w-3.5 text-[#EF4444]" />
                Statement PDF
              </Button>
            </div>
          )}

          {loadingLedger ? (
            <LoadingState rows={3} />
          ) : ledgerWithBalance.length === 0 ? (
            <EmptyState
              title="No ledger entries yet"
              description="Record a payment or add a bill to start tracking this account."
            />
          ) : (
            <div className="rounded-lg border border-[#E2E8F0] overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="text-right">Prev Due</TableHead>
                    <TableHead className="text-right">Bill (+)</TableHead>
                    <TableHead className="text-right">Paid (-)</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ledgerWithBalance.map((row) => (
                    <TableRow key={row.ledger_id}>
                      <TableCell className="whitespace-nowrap">
                        {formatDisplayDate(row.date)}
                      </TableCell>
                      <TableCell className="font-medium text-[#0F172A]">
                        {row.description || "-"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-[#64748B]">
                        {formatINR(row.prevDue)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-[#2563EB]">
                        {row.billAmt > 0 ? formatINR(row.billAmt) : "-"}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-[#16A34A]">
                        {row.paidAmt > 0 ? formatINR(row.paidAmt) : "-"}
                      </TableCell>
                      <TableCell className="text-[#64748B]">
                        {row.paidAmt > 0 ? row.payment_method || "-" : "-"}
                      </TableCell>
                      <TableCell
                        className={`text-right font-bold tabular-nums ${
                          row.runningBalance < 0
                            ? "text-[#16A34A]"
                            : row.runningBalance > 0
                              ? "text-[#EF4444]"
                              : "text-[#0F172A]"
                        }`}
                      >
                        {row.runningBalance < 0
                          ? `Adv: ${formatINR(Math.abs(row.runningBalance))}`
                          : formatINR(row.runningBalance)}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {row.paidAmt > 0 && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                if (!ledgerParty) return;
                                const shopName = ledgerParty.shop || "Shop 1";
                                const shopProf =
                                  settings.shop_profiles?.[shopName];
                                void exportPaymentReceiptPDF({
                                  party: ledgerParty,
                                  row,
                                  branding: {
                                    businessName:
                                      shopProf?.business_name?.trim() ||
                                      activeSettings.business_name,
                                    logoUrl:
                                      shopProf?.logo_url?.trim() ||
                                      activeSettings.logo_url,
                                    address:
                                      shopProf?.address?.trim() ||
                                      activeSettings.address,
                                    phones:
                                      shopProf?.phones &&
                                      shopProf.phones.length > 0
                                        ? shopProf.phones
                                        : activeSettings.phones,
                                  },
                                });
                              }}
                              title="Download Payment Receipt PDF"
                            >
                              <FileDown className="h-3.5 w-3.5 text-[#2563EB]" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() =>
                              ledgerParty && openEditEntry(row, ledgerParty)
                            }
                            title="Edit Entry"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteEntryTarget(row)}
                            title="Delete Entry"
                            className="hover:bg-[#FEF2F2] hover:text-[#EF4444]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={Boolean(deletePartyTarget)}
        onOpenChange={(open) => !open && setDeletePartyTarget(null)}
        title={`Delete ${singular}`}
        description={`Are you sure you want to delete "${deletePartyTarget?.name}"?`}
        loading={deletingParty}
        onConfirm={handleDeleteParty}
      />

      <DeleteConfirmDialog
        open={Boolean(deleteEntryTarget)}
        onOpenChange={(open) => !open && setDeleteEntryTarget(null)}
        title="Delete Ledger Entry"
        description={`Delete this ${deleteEntryTarget?.entry_type} entry of ${formatINR(deleteEntryTarget?.amount ?? 0)}?`}
        loading={deletingEntry}
        onConfirm={handleDeleteEntry}
      />
    </div>
  );
}
