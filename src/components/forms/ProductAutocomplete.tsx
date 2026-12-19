"use client";

import React from "react";
import { Input } from "@/components/ui/input";
import { cn, normalizeProductName } from "@/lib/utils";

interface ProductAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  suggestions: string[];
  placeholder?: string;
  id?: string;
  disabled?: boolean;
}

export function ProductAutocomplete({
  value,
  onChange,
  suggestions,
  placeholder = "e.g. Cotton Shirt",
  id,
  disabled,
}: ProductAutocompleteProps) {
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const query = normalizeProductName(value).toLowerCase();
  const filtered = React.useMemo(() => {
    if (!query) return suggestions.slice(0, 8);
    return suggestions
      .filter((s) => s.toLowerCase().includes(query))
      .slice(0, 8);
  }, [suggestions, query]);

  React.useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <Input
        id={id}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onBlur={() => {
          // Normalize extra whitespace on blur while allowing free-text entry
          const normalized = normalizeProductName(value);
          if (normalized !== value) {
            onChange(normalized);
          }
        }}
      />
      {open && filtered.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-48 overflow-y-auto rounded-lg border border-[#E2E8F0] bg-white p-1 shadow-md">
          {filtered.map((item) => (
            <button
              key={item}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(item);
                setOpen(false);
              }}
              className={cn(
                "flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-sm text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer",
                item.toLowerCase() === query && "bg-[#EFF6FF] text-[#2563EB] font-medium"
              )}
            >
              {item}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
