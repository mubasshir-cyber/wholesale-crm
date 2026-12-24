"use client";

import React from "react";
import { Calculator, X, Copy, Check, Delete, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatINR, roundCurrency } from "@/lib/utils";

type CalcTab = "calc" | "margin" | "breakeven";

function evalBasicExpression(expr: string): string {
  const cleaned = expr.replace(/×/g, "*").replace(/÷/g, "/").replace(/\s+/g, "");
  if (!cleaned || !/^[0-9+\-*/.%()]+$/.test(cleaned)) return "Error";
  try {
    // Handle trailing % like 500+10% -> 500+50 or 200*10% -> 20
    const normalized = cleaned.replace(/(\d+(?:\.\d+)?)%/g, "($1/100)");
    const fn = new Function(`"use strict"; return (${normalized});`);
    const result = fn();
    if (typeof result !== "number" || !Number.isFinite(result)) return "Error";
    return String(roundCurrency(result));
  } catch {
    return "Error";
  }
}

export function SmartCalculator() {
  const [open, setOpen] = React.useState(false);
  const [tab, setTab] = React.useState<CalcTab>("calc");
  const [copied, setCopied] = React.useState(false);
  const [soundOn, setSoundOn] = React.useState(true);
  const audioCtxRef = React.useRef<AudioContext | null>(null);

  function triggerFeedback(kind: "digit" | "op" | "eq" | "clear" = "digit") {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(kind === "eq" || kind === "clear" ? 18 : 10);
      } catch {
        // Ignore unsupported environments
      }
    }
    if (!soundOn || typeof window === "undefined") return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new Ctx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        void ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value =
        kind === "eq" ? 1050 : kind === "op" ? 680 : kind === "clear" ? 520 : 880;
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.028);
    } catch {
      // Ignore audio errors
    }
  }

  // Standard Calc state
  const [expr, setExpr] = React.useState("");
  const [result, setResult] = React.useState("0");

  // Wholesale Margin state
  const [costRate, setCostRate] = React.useState("170");
  const [pcs, setPcs] = React.useState("100");
  const [extraExp, setExtraExp] = React.useState("0");
  const [marginPct, setMarginPct] = React.useState("20");

  // Break-Even state
  const [lossAmt, setLossAmt] = React.useState("15000");
  const [unsoldPcs, setUnsoldPcs] = React.useState("100");

  function handleKeyPress(key: string) {
    if (key === "C") {
      triggerFeedback("clear");
      setExpr("");
      setResult("0");
      return;
    }
    if (key === "DEL") {
      triggerFeedback("clear");
      setExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (key === "=") {
      triggerFeedback("eq");
      if (!expr) return;
      const out = evalBasicExpression(expr);
      setResult(out);
      if (out !== "Error") setExpr(out);
      return;
    }
    triggerFeedback(["÷", "×", "-", "+", "%"].includes(key) ? "op" : "digit");
    setExpr((prev) => prev + key);
  }

  function handleCopy(val: string) {
    if (!val || val === "Error") return;
    void navigator.clipboard?.writeText(val);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  // Margin calculations
  const cRate = Number(costRate) || 0;
  const cPcs = Math.max(0, Number(pcs) || 0);
  const cExp = Number(extraExp) || 0;
  const mPct = Number(marginPct) || 0;
  const totalCost = roundCurrency(cRate * cPcs + cExp);
  const costPerPcs = cPcs > 0 ? roundCurrency(totalCost / cPcs) : 0;
  const sellPerPcs = roundCurrency(costPerPcs * (1 + mPct / 100));
  const totalSale = roundCurrency(sellPerPcs * cPcs);
  const netProfit = roundCurrency(totalSale - totalCost);

  // Break-even calculations
  const bLoss = Math.max(0, Number(lossAmt) || 0);
  const bPcs = Math.max(0, Number(unsoldPcs) || 0);
  const breakEvenRate = bPcs > 0 ? roundCurrency(bLoss / bPcs) : 0;

  const buttons = [
    ["C", "DEL", "%", "÷"],
    ["7", "8", "9", "×"],
    ["4", "5", "6", "-"],
    ["1", "2", "3", "+"],
    ["0", "00", ".", "="],
  ];

  return (
    <div className="fixed bottom-20 right-4 z-40 lg:bottom-6 lg:right-6 print:hidden flex flex-col items-end">
      <div
        aria-hidden={!open}
        className={`mb-3 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl overflow-hidden origin-bottom-right transition-all duration-200 ease-out ${
          open
            ? "opacity-100 scale-100 translate-y-0 pointer-events-auto"
            : "opacity-0 scale-95 translate-y-3 pointer-events-none h-0 mb-0 border-0 shadow-none"
        }`}
      >
          {/* Header */}
          <div className="flex items-center justify-between bg-[#0F172A] px-3.5 py-2.5 text-white">
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-[#60A5FA]" />
              <span className="text-xs font-semibold">Smart Calculator</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSoundOn((s) => !s)}
                className="rounded-md p-1 text-[#94A3B8] hover:bg-white/10 hover:text-white cursor-pointer"
                title={soundOn ? "Mute key sound" : "Enable key sound"}
                aria-label={soundOn ? "Mute key sound" : "Enable key sound"}
              >
                {soundOn ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md p-1 text-[#94A3B8] hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Close calculator"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-3 gap-1 bg-[#F1F5F9] p-1 text-[11px] font-medium">
            {(
              [
                ["calc", "Standard"],
                ["margin", "Margin %"],
                ["breakeven", "Break-Even"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`rounded-md py-1.5 transition cursor-pointer ${
                  tab === id
                    ? "bg-white text-[#0F172A] shadow-xs font-semibold"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Standard Calc */}
          {tab === "calc" && (
            <div className="p-3 space-y-2.5">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-right">
                <div className="min-h-[16px] truncate font-mono text-xs text-[#64748B]">
                  {expr || "0"}
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(result)}
                    className="rounded p-1 text-[#64748B] hover:bg-[#E2E8F0] cursor-pointer"
                    title="Copy result"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <span className="truncate font-mono text-xl font-bold text-[#0F172A] tabular-nums">
                    {result}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {buttons.flat().map((btn) => {
                  const isEq = btn === "=";
                  const isOp = ["÷", "×", "-", "+", "%"].includes(btn);
                  const isClear = btn === "C" || btn === "DEL";
                  return (
                    <button
                      key={btn}
                      type="button"
                      onClick={() => handleKeyPress(btn)}
                      className={`flex h-9 items-center justify-center rounded-lg text-xs font-semibold transition active:scale-95 cursor-pointer ${
                        isEq
                          ? "bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
                          : isOp
                            ? "bg-[#EFF6FF] text-[#2563EB] hover:bg-[#DBEAFE]"
                            : isClear
                              ? "bg-[#FEF2F2] text-[#EF4444] hover:bg-[#FEE2E2]"
                              : "bg-[#F8FAFC] text-[#0F172A] hover:bg-[#E2E8F0]"
                      }`}
                    >
                      {btn === "DEL" ? <Delete className="h-3.5 w-3.5" /> : btn}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Margin & Selling Price */}
          {tab === "margin" && (
            <div className="p-3 space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[11px]">Buy Rate (₹/PCS)</Label>
                  <Input
                    type="number"
                    value={costRate}
                    onChange={(e) => setCostRate(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Qty (PCS)</Label>
                  <Input
                    type="number"
                    value={pcs}
                    onChange={(e) => setPcs(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Extra Expense (₹)</Label>
                  <Input
                    type="number"
                    value={extraExp}
                    onChange={(e) => setExtraExp(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Profit Margin (%)</Label>
                  <Input
                    type="number"
                    value={marginPct}
                    onChange={(e) => setMarginPct(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Cost / PCS (incl. exp)</span>
                  <span className="font-semibold tabular-nums">
                    {formatINR(costPerPcs)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Sell Rate / PCS</span>
                  <span className="font-bold text-[#2563EB] tabular-nums">
                    {formatINR(sellPerPcs)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#E2E8F0] pt-1.5">
                  <span className="text-[#64748B]">Total Sale</span>
                  <span className="font-semibold tabular-nums">
                    {formatINR(totalSale)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Net Profit</span>
                  <span className="font-bold text-[#16A34A] tabular-nums">
                    {formatINR(netProfit)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Break-Even Rate */}
          {tab === "breakeven" && (
            <div className="p-3 space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[11px]">Loss / Target (₹)</Label>
                  <Input
                    type="number"
                    value={lossAmt}
                    onChange={(e) => setLossAmt(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Balance PCS</Label>
                  <Input
                    type="number"
                    value={unsoldPcs}
                    onChange={(e) => setUnsoldPcs(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-center space-y-1">
                <p className="text-[11px] font-medium text-[#166534]">
                  Sell remaining {bPcs} PCS at this rate to break even
                </p>
                <p className="text-lg font-bold text-[#16A34A] tabular-nums">
                  {formatINR(breakEvenRate)} / PCS
                </p>
              </div>
            </div>
          )}
      </div>

      <Button
        type="button"
        size="icon"
        onClick={() => setOpen((o) => !o)}
        className="h-12 w-12 rounded-full bg-[#0F172A] text-white shadow-lg hover:bg-[#1E293B] transition-transform duration-200 active:scale-95 cursor-pointer"
        title="Smart Calculator"
        aria-label={open ? "Close Smart Calculator" : "Open Smart Calculator"}
      >
        <span
          className={`transition-transform duration-200 ${
            open ? "rotate-90" : "rotate-0"
          }`}
        >
          {open ? <X className="h-5 w-5" /> : <Calculator className="h-5 w-5" />}
        </span>
      </Button>
    </div>
  );
}
