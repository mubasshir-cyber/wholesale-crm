"use client";

import React from "react";
import { Input } from "@/components/ui/input";

function formatIndianInput(raw: string): string {
  if (!raw) return "";
  const cleaned = raw.replace(/,/g, "").replace(/[^\d.]/g, "");
  if (!cleaned) return "";

  const dotIdx = cleaned.indexOf(".");
  const intPartRaw = dotIdx === -1 ? cleaned : cleaned.slice(0, dotIdx);
  const decPart = dotIdx === -1 ? null : cleaned.slice(dotIdx + 1).replace(/\./g, "").slice(0, 2);

  const intNum = intPartRaw === "" ? 0 : Number(intPartRaw);
  const formattedInt = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(Number.isFinite(intNum) ? intNum : 0);

  if (decPart !== null) {
    return `${formattedInt}.${decPart}`;
  }
  return formattedInt;
}

export function parseNumericInput(raw: string): number {
  const cleaned = raw.replace(/,/g, "").replace(/[^\d.]/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

interface CurrencyInputProps
  extends Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type"> {
  value: number | string;
  onValueChange: (numericValue: number, rawFormatted: string) => void;
}

export function CurrencyInput({
  value,
  onValueChange,
  ...props
}: CurrencyInputProps) {
  const displayValue = React.useMemo(() => {
    if (value === "" || value === null || value === undefined) return "";
    const str = typeof value === "number" ? (value === 0 ? "" : String(value)) : String(value);
    return formatIndianInput(str);
  }, [value]);

  return (
    <Input
      type="text"
      inputMode="decimal"
      value={displayValue}
      onChange={(e) => {
        const formatted = formatIndianInput(e.target.value);
        const numeric = parseNumericInput(formatted);
        onValueChange(numeric, formatted);
      }}
      {...props}
    />
  );
}
