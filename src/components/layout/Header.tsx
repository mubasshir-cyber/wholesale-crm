"use client";

import React from "react";
import { Menu, Calendar, Store } from "lucide-react";
import { usePathname } from "next/navigation";
import { getHeaderDateIST } from "@/lib/date-utils";
import { useAppSettings } from "@/components/layout/SettingsContext";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/purchases": "Purchases",
  "/sales": "Sales",
  "/expenses": "Expenses",
  "/saving": "Saving",
  "/customers": "Customers",
  "/buyers": "Buyers",
  "/transactions": "Transactions",
  "/pcs-transactions": "PCS Transactions",
  "/reports": "Reports",
  "/settings": "Settings",
};

interface HeaderProps {
  onOpenMobile: () => void;
}

export function Header({ onOpenMobile }: HeaderProps) {
  const pathname = usePathname();
  const { settings, activeShop, setActiveShop } = useAppSettings();
  const [dateLabel, setDateLabel] = React.useState<string>("");

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDateLabel(getHeaderDateIST());
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const title =
    Object.entries(PAGE_TITLES).find(
      ([path]) => pathname === path || pathname.startsWith(`${path}/`)
    )?.[1] ?? "Wholesale CRM";

  return (
    <header className="no-print sticky top-0 z-20 flex h-15 items-center justify-between gap-2 border-b border-[#E2E8F0] bg-white/95 px-3.5 backdrop-blur-xs sm:px-6">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobile}
          className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] lg:hidden cursor-pointer"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="truncate text-base font-semibold text-[#0F172A] sm:text-lg">
          {title}
        </h1>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div className="flex items-center gap-1.5">
          <Select value={activeShop} onValueChange={setActiveShop}>
            <SelectTrigger className="h-8 w-[120px] sm:w-[160px] text-xs font-medium">
              <div className="flex items-center gap-1.5 truncate">
                <Store className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                <SelectValue />
              </div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Shops</SelectItem>
              {settings.shops.map((shop) => (
                <SelectItem key={shop} value={shop}>
                  {shop}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {dateLabel && (
          <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#475569]">
            <Calendar className="h-3.5 w-3.5 text-[#64748B]" />
            <span>{dateLabel}</span>
            <span className="text-[#94A3B8]">IST</span>
          </div>
        )}
        <div className="hidden sm:block rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A]">
          INR (₹)
        </div>
      </div>
    </header>
  );
}
