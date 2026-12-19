"use client";

import React from "react";
import { Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { DatePreset } from "@/lib/date-utils";

const PRESETS: { id: DatePreset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "this_week", label: "This Week" },
  { id: "this_month", label: "This Month" },
  { id: "this_year", label: "This Year" },
  { id: "custom", label: "Custom" },
];

interface DateRangeFilterProps {
  preset: DatePreset;
  startDate: string;
  endDate: string;
  onPresetChange: (preset: DatePreset) => void;
  onCustomRangeChange: (startDate: string, endDate: string) => void;
}

export function DateRangeFilter({
  preset,
  startDate,
  endDate,
  onPresetChange,
  onCustomRangeChange,
}: DateRangeFilterProps) {
  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white p-1">
        {PRESETS.map((p) => (
          <Button
            key={p.id}
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onPresetChange(p.id)}
            className={cn(
              "h-7 shrink-0 whitespace-nowrap px-2.5 text-xs font-medium",
              preset === p.id
                ? "bg-[#2563EB] text-white hover:bg-[#1D4ED8] hover:text-white"
                : "text-[#64748B] hover:text-[#0F172A]"
            )}
          >
            {p.label}
          </Button>
        ))}
      </div>

      {preset === "custom" ? (
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:flex">
          <Input
            type="date"
            value={startDate}
            onChange={(e) => onCustomRangeChange(e.target.value, endDate)}
            className="h-8 w-full sm:w-36 text-xs"
            aria-label="Custom start date"
          />
          <span className="text-xs text-[#64748B]">to</span>
          <Input
            type="date"
            value={endDate}
            onChange={(e) => onCustomRangeChange(startDate, e.target.value)}
            className="h-8 w-full sm:w-36 text-xs"
            aria-label="Custom end date"
          />
        </div>
      ) : (
        <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
          <Calendar className="h-3.5 w-3.5" />
          <span>
            {startDate === endDate ? startDate : `${startDate} to ${endDate}`}
          </span>
        </div>
      )}
    </div>
  );
}
