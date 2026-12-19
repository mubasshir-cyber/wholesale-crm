"use client";

import React from "react";
import { DEFAULT_SETTINGS } from "@/config/constants";
import type { AppSettings } from "@/types/settings";

interface SettingsContextValue {
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
}

const SettingsContext = React.createContext<SettingsContextValue>({
  settings: DEFAULT_SETTINGS,
  setSettings: () => undefined,
});

export function SettingsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [settings, setSettings] = React.useState<AppSettings>(DEFAULT_SETTINGS);

  React.useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/settings");
        if (!res.ok) return;
        const json = await res.json();
        if (json.success && json.data) {
          setSettings(json.data);
        }
      } catch {
        // Keep default settings if offline/unconfigured
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    if (settings.business_name) {
      document.title = `${settings.business_name} — Business Management`;
    }
    if (settings.logo_url) {
      let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        document.head.appendChild(link);
      }
      link.href = settings.logo_url;
    }
  }, [settings.business_name, settings.logo_url]);

  return (
    <SettingsContext.Provider value={{ settings, setSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useAppSettings() {
  return React.useContext(SettingsContext);
}
