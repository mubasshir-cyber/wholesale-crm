"use client";

import React from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { SmartCalculator } from "@/components/forms/SmartCalculator";
import {
  SettingsProvider,
  useAppSettings,
} from "@/components/layout/SettingsContext";
import { cn } from "@/lib/utils";

function ShellInner({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const { activeSettings } = useAppSettings();

  return (
    <div className="min-h-screen bg-[#F8FAFC] overflow-x-hidden">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        businessName={activeSettings.business_name}
        logoUrl={activeSettings.logo_url}
      />
      <div
        className={cn(
          "flex min-h-screen min-w-0 flex-col transition-all duration-200 print-full-width",
          collapsed ? "lg:pl-16" : "lg:pl-60"
        )}
      >
        <Header onOpenMobile={() => setMobileOpen(true)} />
        <main className="flex-1 min-w-0 p-3.5 pb-20 sm:p-6 lg:pb-6 print-full-width">
          <div className="mx-auto max-w-7xl min-w-0 space-y-5 sm:space-y-6">
            {children}
          </div>
        </main>
      </div>
      <MobileBottomNav />
      <SmartCalculator />
    </div>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  return (
    <SettingsProvider>
      <ShellInner>{children}</ShellInner>
    </SettingsProvider>
  );
}
