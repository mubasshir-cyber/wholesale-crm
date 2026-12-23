"use client";

import React from "react";
import { DEFAULT_SETTINGS } from "@/config/constants";
import { getClientCache, setClientCache } from "@/lib/client-cache";
import type { AppSettings } from "@/types/settings";

const ACTIVE_SHOP_STORAGE_KEY = "wcrm_active_shop";

interface SettingsContextValue {
  settings: AppSettings;
  activeSettings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  activeShop: string; // "all" or a shop name
  setActiveShop: React.Dispatch<React.SetStateAction<string>>;
}

const SettingsContext = React.createContext<SettingsContextValue>({
  settings: DEFAULT_SETTINGS,
  activeSettings: DEFAULT_SETTINGS,
  setSettings: () => undefined,
  activeShop: "all",
  setActiveShop: () => undefined,
});

export function SettingsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [settings, setSettings] = React.useState<AppSettings>(DEFAULT_SETTINGS);
  const [activeShop, setActiveShopState] = React.useState<string>("all");

  const setActiveShop = React.useCallback<
    React.Dispatch<React.SetStateAction<string>>
  >((value) => {
    setActiveShopState((prev) => {
      const next = typeof value === "function" ? value(prev) : value;
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(ACTIVE_SHOP_STORAGE_KEY, next);
        } catch {
          // Ignore storage errors
        }
      }
      return next;
    });
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const savedShop = window.localStorage.getItem(ACTIVE_SHOP_STORAGE_KEY);
        if (savedShop) {
          setActiveShopState(savedShop);
        }
      } catch {
        // Ignore storage errors
      }

      const cachedSettings = getClientCache<AppSettings>("/api/settings");
      if (cachedSettings) {
        setSettings({
          ...DEFAULT_SETTINGS,
          ...cachedSettings,
          shops:
            Array.isArray(cachedSettings.shops) &&
              cachedSettings.shops.length > 0
              ? cachedSettings.shops
              : DEFAULT_SETTINGS.shops,
        });
      }

      try {
        const res = await fetch("/api/bootstrap");
        if (!res.ok) return;
        const json = await res.json();
        if (json.success && json.data) {
          const d = json.data;
          if (Array.isArray(d.purchases)) setClientCache("/api/purchases", d.purchases);
          if (Array.isArray(d.sales)) setClientCache("/api/sales", d.sales);
          if (Array.isArray(d.expenses)) setClientCache("/api/expenses", d.expenses);
          if (Array.isArray(d.savings)) setClientCache("/api/savings", d.savings);
          if (Array.isArray(d.customers)) setClientCache("/api/parties?type=customer", d.customers);
          if (Array.isArray(d.buyers)) setClientCache("/api/parties?type=buyer", d.buyers);
          if (Array.isArray(d.products)) setClientCache("/api/products", d.products);
          if (d.settings) {
            const nextSettings: AppSettings = {
              ...DEFAULT_SETTINGS,
              ...d.settings,
              shops:
                Array.isArray(d.settings.shops) && d.settings.shops.length > 0
                  ? d.settings.shops
                  : DEFAULT_SETTINGS.shops,
            };
            setClientCache("/api/settings", nextSettings);
            setSettings(nextSettings);
          }
        }
      } catch {
        // Keep default/cached settings if offline/unconfigured
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const activeSettings = React.useMemo<AppSettings>(() => {
    if (activeShop === "all") return settings;
    const profile = settings.shop_profiles?.[activeShop];
    if (!profile) {
      return {
        ...settings,
        business_name: activeShop,
      };
    }
    return {
      ...settings,
      business_name: profile.business_name?.trim() || activeShop,
      logo_url: profile.logo_url?.trim() || settings.logo_url,
      address: profile.address?.trim() || settings.address || "",
      phones:
        profile.phones && profile.phones.length > 0
          ? profile.phones
          : settings.phones ?? [],
      expense_categories:
        profile.expense_categories && profile.expense_categories.length > 0
          ? profile.expense_categories
          : settings.expense_categories,
    };
  }, [settings, activeShop]);

  React.useEffect(() => {
    if (activeSettings.business_name) {
      document.title = `${activeSettings.business_name} - Business Management`;
    }
    if (activeSettings.logo_url) {
      let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        document.head.appendChild(link);
      }
      link.href = activeSettings.logo_url;
    }
  }, [activeSettings.business_name, activeSettings.logo_url]);

  return (
    <SettingsContext.Provider
      value={{ settings, activeSettings, setSettings, activeShop, setActiveShop }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useAppSettings() {
  return React.useContext(SettingsContext);
}
