"use client";

import React from "react";
import { Plus, X, Save, RotateCcw, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ErrorState, LoadingState } from "@/components/ui/state-blocks";
import { useAppSettings } from "@/components/layout/SettingsContext";
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_SETTINGS,
} from "@/config/constants";
import type { AppSettings } from "@/types/settings";

function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file"));
      img.onload = () => {
        const maxDim = 160;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas not supported"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/png"));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function SettingsPage() {
  const { setSettings: setGlobalSettings } = useAppSettings();
  const [settings, setSettings] = React.useState<AppSettings | null>(null);
  const [businessName, setBusinessName] = React.useState("");
  const [logoUrl, setLogoUrl] = React.useState(DEFAULT_SETTINGS.logo_url);
  const [categories, setCategories] = React.useState<string[]>([]);
  const [newCategory, setNewCategory] = React.useState("");

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const fetchSettings = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/settings");
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load settings");
      }
      setSettings(json.data);
      setBusinessName(json.data.business_name);
      setLogoUrl(json.data.logo_url || DEFAULT_SETTINGS.logo_url);
      setCategories(json.data.expense_categories);
      setGlobalSettings(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, [setGlobalSettings]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void fetchSettings();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchSettings]);

  async function handleLogoFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      if (dataUrl.length > 45000) {
        toast.error("Image is too complex for Google Sheets. Try a simpler logo.");
        return;
      }
      setLogoUrl(dataUrl);
      toast.success("Logo ready — click Save Settings to apply");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load logo");
    }
  }

  function handleAddCategory() {
    const trimmed = newCategory.trim();
    if (!trimmed) return;
    if (categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      toast.error("Category already exists");
      return;
    }
    setCategories((prev) => [...prev, trimmed]);
    setNewCategory("");
  }

  function handleRemoveCategory(cat: string) {
    if (categories.length <= 1) {
      toast.error("At least one expense category is required");
      return;
    }
    setCategories((prev) => prev.filter((c) => c !== cat));
  }

  function handleResetCategories() {
    setCategories([...DEFAULT_EXPENSE_CATEGORIES]);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!businessName.trim()) {
      toast.error("Business name is required");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          business_name: businessName.trim(),
          logo_url: logoUrl.trim() || DEFAULT_SETTINGS.logo_url,
          expense_categories: categories,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save settings");
      }
      setSettings(json.data);
      setGlobalSettings(json.data);
      toast.success("Settings saved and applied");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState rows={4} />;
  if (error) return <ErrorState message={error} onRetry={fetchSettings} />;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">Settings</h2>
        <p className="text-xs text-[#64748B]">
          Configure your wholesale business profile, logo, and expense categories.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>Business Profile &amp; Logo</CardTitle>
            <CardDescription>
              Stored in the Settings tab of your Google Spreadsheet and reflected across the app.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#0F172A]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoUrl || DEFAULT_SETTINGS.logo_url}
                  alt={businessName || "Business Logo"}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="flex-1 space-y-2">
                <Label htmlFor="logo-url">Brand Logo (Upload or URL)</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload Logo
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setLogoUrl(DEFAULT_SETTINGS.logo_url)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Default
                  </Button>
                </div>
                <Input
                  id="logo-url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="/logo.svg or https://..."
                  className="text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="business-name">Business Name</Label>
              <Input
                id="business-name"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>Currency</Label>
                <Input
                  value={`${settings?.currency ?? "INR"} (${settings?.currency_symbol ?? "₹"})`}
                  disabled
                />
              </div>
              <div className="space-y-1">
                <Label>Timezone</Label>
                <Input value={settings?.timezone ?? "Asia/Kolkata"} disabled />
              </div>
              <div className="space-y-1">
                <Label>Application Version</Label>
                <Input
                  value={settings?.application_version ?? "1.0.0"}
                  disabled
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Expense Categories</CardTitle>
              <CardDescription>
                Manage categories shown in the Expense Management dropdown.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleResetCategories}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Defaults
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Input
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Add new category (e.g. Insurance)"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddCategory();
                  }
                }}
              />
              <Button type="button" variant="outline" onClick={handleAddCategory}>
                <Plus className="h-4 w-4" />
                Add
              </Button>
            </div>

            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <Badge
                  key={cat}
                  variant="secondary"
                  className="gap-1.5 px-3 py-1 text-xs"
                >
                  <span>{cat}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveCategory(cat)}
                    className="rounded-full p-0.5 text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#EF4444] cursor-pointer"
                    aria-label={`Remove ${cat}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Settings"}
          </Button>
        </div>
      </form>
    </div>
  );
}
