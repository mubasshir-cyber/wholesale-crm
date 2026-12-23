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
import { invalidateClientCache, setClientCache } from "@/lib/client-cache";
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_SETTINGS,
  DEFAULT_SHOPS,
} from "@/config/constants";
import type { AppSettings, ShopProfile } from "@/types/settings";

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
  const {
    setSettings: setGlobalSettings,
    activeShop,
    setActiveShop,
  } = useAppSettings();
  const [settings, setSettings] = React.useState<AppSettings | null>(null);
  const [businessName, setBusinessName] = React.useState("");
  const [logoUrl, setLogoUrl] = React.useState(DEFAULT_SETTINGS.logo_url);
  const [address, setAddress] = React.useState("");
  const [phones, setPhones] = React.useState<string[]>([]);
  const [newPhone, setNewPhone] = React.useState("");
  const [shopNewPhone, setShopNewPhone] = React.useState("");
  const [categories, setCategories] = React.useState<string[]>([]);
  const [newCategory, setNewCategory] = React.useState("");
  const [shops, setShops] = React.useState<string[]>([...DEFAULT_SHOPS]);
  const [newShop, setNewShop] = React.useState("");
  const [shopProfiles, setShopProfiles] = React.useState<
    Record<string, ShopProfile>
  >({});
  const [selectedTab, setSelectedTab] = React.useState<"global" | number>(
    "global"
  );
  const [shopNewCat, setShopNewCat] = React.useState("");
  const shopFileInputRef = React.useRef<HTMLInputElement>(null);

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
      setAddress(json.data.address || "");
      setPhones(Array.isArray(json.data.phones) ? json.data.phones : []);
      setCategories(json.data.expense_categories);
      setShops(
        Array.isArray(json.data.shops) && json.data.shops.length > 0
          ? json.data.shops
          : [...DEFAULT_SHOPS]
      );
      setShopProfiles(json.data.shop_profiles ?? {});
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
      toast.success("Logo ready - click Save Settings to apply");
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

  function handleAddShop() {
    const trimmed = newShop.trim();
    if (!trimmed) return;
    if (shops.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      toast.error("Shop already exists");
      return;
    }
    setShops((prev) => [...prev, trimmed]);
    setNewShop("");
  }

  function handleUpdateShopName(index: number, value: string) {
    const oldName = shops[index];
    setShops((prev) => prev.map((s, i) => (i === index ? value : s)));
    if (oldName && value && oldName !== value) {
      setShopProfiles((prev) => {
        if (!prev[oldName]) return prev;
        const next = { ...prev };
        next[value] = next[oldName];
        delete next[oldName];
        return next;
      });
    }
  }

  function handleRemoveShop(index: number) {
    if (shops.length <= 1) {
      toast.error("At least one shop is required");
      return;
    }
    const removedName = shops[index];
    setShops((prev) => prev.filter((_, i) => i !== index));
    if (removedName) {
      setShopProfiles((prev) => {
        if (!prev[removedName]) return prev;
        const next = { ...prev };
        delete next[removedName];
        return next;
      });
    }
    if (typeof selectedTab === "number" && selectedTab >= shops.length - 1) {
      setSelectedTab("global");
    }
  }

  function updateShopProfile(shopName: string, patch: Partial<ShopProfile>) {
    setShopProfiles((prev) => ({
      ...prev,
      [shopName]: {
        ...prev[shopName],
        ...patch,
      },
    }));
  }

  async function handleShopLogoFileChange(
    shopName: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      if (dataUrl.length > 45000) {
        toast.error("Image is too complex for Google Sheets. Try a simpler logo.");
        return;
      }
      updateShopProfile(shopName, { logo_url: dataUrl });
      toast.success("Shop logo ready - click Save Settings to apply");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load logo");
    }
  }

  function handleAddPhone() {
    const trimmed = newPhone.trim();
    if (!trimmed) return;
    if (phones.some((p) => p === trimmed)) {
      toast.error("Mobile number already added");
      return;
    }
    setPhones((prev) => [...prev, trimmed]);
    setNewPhone("");
  }

  function handleRemovePhone(phone: string) {
    setPhones((prev) => prev.filter((p) => p !== phone));
  }

  function handleAddShopPhone(shopName: string) {
    const trimmed = shopNewPhone.trim();
    if (!trimmed) return;
    const currentPhones = shopProfiles[shopName]?.phones ?? phones;
    if (currentPhones.some((p) => p === trimmed)) {
      toast.error("Mobile number already added");
      return;
    }
    updateShopProfile(shopName, {
      phones: [...currentPhones, trimmed],
    });
    setShopNewPhone("");
  }

  function handleRemoveShopPhone(shopName: string, phone: string) {
    const currentPhones = shopProfiles[shopName]?.phones ?? phones;
    updateShopProfile(shopName, {
      phones: currentPhones.filter((p) => p !== phone),
    });
  }

  function handleAddShopCategory(shopName: string) {
    const trimmed = shopNewCat.trim();
    if (!trimmed) return;
    const currentCats =
      shopProfiles[shopName]?.expense_categories ?? categories;
    if (currentCats.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      toast.error("Category already exists");
      return;
    }
    updateShopProfile(shopName, {
      expense_categories: [...currentCats, trimmed],
    });
    setShopNewCat("");
  }

  function handleRemoveShopCategory(shopName: string, cat: string) {
    const currentCats =
      shopProfiles[shopName]?.expense_categories ?? categories;
    if (currentCats.length <= 1) {
      toast.error("At least one expense category is required");
      return;
    }
    updateShopProfile(shopName, {
      expense_categories: currentCats.filter((c) => c !== cat),
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!businessName.trim()) {
      toast.error("Business name is required");
      return;
    }
    const cleanedShops = shops.map((s) => s.trim()).filter(Boolean);
    if (cleanedShops.length === 0) {
      toast.error("At least one shop is required");
      return;
    }
    const uniqueShops = Array.from(
      new Set(cleanedShops.map((s) => s.toLowerCase()))
    );
    if (uniqueShops.length !== cleanedShops.length) {
      toast.error("Shop names must be unique");
      return;
    }

    setSaving(true);
    try {
      const prevShops: string[] = settings?.shops ?? [...DEFAULT_SHOPS];
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          business_name: businessName.trim(),
          logo_url: logoUrl.trim() || DEFAULT_SETTINGS.logo_url,
          address: address.trim(),
          phones,
          expense_categories: categories,
          shops: cleanedShops,
          shop_profiles: shopProfiles,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save settings");
      }
      setSettings(json.data);
      setShops(json.data.shops);
      setShopProfiles(json.data.shop_profiles ?? {});
      setGlobalSettings(json.data);
      setClientCache("/api/settings", json.data);

      // Keep activeShop in sync if the active shop was renamed or removed
      if (activeShop !== "all") {
        const oldIdx = prevShops.indexOf(activeShop);
        if (oldIdx !== -1 && json.data.shops[oldIdx]) {
          setActiveShop(json.data.shops[oldIdx]);
        } else if (!json.data.shops.includes(activeShop)) {
          setActiveShop("all");
        }
      }
      if (JSON.stringify(prevShops) !== JSON.stringify(json.data.shops)) {
        invalidateClientCache();
      }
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
          Configure global defaults or customize separate settings for each shop.
        </p>
      </div>

      {/* Global vs Per-Shop Settings Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <Button
          type="button"
          size="sm"
          className="shrink-0 whitespace-nowrap"
          variant={selectedTab === "global" ? "default" : "outline"}
          onClick={() => setSelectedTab("global")}
        >
          All Shops (Global)
        </Button>
        {shops.map((shop, idx) => (
          <Button
            key={idx}
            type="button"
            size="sm"
            className="shrink-0 whitespace-nowrap"
            variant={selectedTab === idx ? "default" : "outline"}
            onClick={() => setSelectedTab(idx)}
          >
            {shop.trim() || `Shop ${idx + 1}`}
          </Button>
        ))}
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {selectedTab !== "global" && shops[selectedTab] !== undefined ? (
          (() => {
            const currentShopName = shops[selectedTab];
            const profile = shopProfiles[currentShopName] ?? {};
            const shopLogo = profile.logo_url || logoUrl || DEFAULT_SETTINGS.logo_url;
            const shopCats =
              profile.expense_categories && profile.expense_categories.length > 0
                ? profile.expense_categories
                : categories;

            return (
              <>
                <Card>
                  <CardHeader>
                    <CardTitle>
                      {currentShopName || `Shop ${selectedTab + 1}`} - Profile &amp; Logo
                    </CardTitle>
                    <CardDescription>
                      Shown in the sidebar, browser tab, and PDF/Excel exports when this shop is active.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#0F172A]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={shopLogo}
                          alt={currentShopName}
                          className="h-full w-full object-cover"
                        />
                      </div>

                      <div className="flex-1 space-y-2">
                        <Label>Shop Logo (Upload or URL)</Label>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            ref={shopFileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={(e) =>
                              handleShopLogoFileChange(currentShopName, e)
                            }
                            className="hidden"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => shopFileInputRef.current?.click()}
                          >
                            <Upload className="h-3.5 w-3.5" />
                            Upload Logo
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              updateShopProfile(currentShopName, { logo_url: "" })
                            }
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Use Global Logo
                          </Button>
                        </div>
                        <Input
                          value={profile.logo_url ?? ""}
                          onChange={(e) =>
                            updateShopProfile(currentShopName, {
                              logo_url: e.target.value,
                            })
                          }
                          placeholder="Leave blank to use Global Logo"
                          className="text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label>Shop Name (Switcher &amp; Sheet)</Label>
                        <Input
                          value={currentShopName}
                          onChange={(e) =>
                            handleUpdateShopName(selectedTab, e.target.value)
                          }
                          placeholder={`Shop ${selectedTab + 1}`}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Display / Business Name (Optional)</Label>
                        <Input
                          value={profile.business_name ?? ""}
                          onChange={(e) =>
                            updateShopProfile(currentShopName, {
                              business_name: e.target.value,
                            })
                          }
                          placeholder={`Defaults to "${currentShopName}"`}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label>Shop Address (Optional, shown on PDFs)</Label>
                      <Input
                        value={profile.address ?? ""}
                        onChange={(e) =>
                          updateShopProfile(currentShopName, {
                            address: e.target.value,
                          })
                        }
                        placeholder="Leave blank to use Global Address"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label>Shop Mobile Numbers (shown on PDFs)</Label>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() =>
                            updateShopProfile(currentShopName, {
                              phones: [...phones],
                            })
                          }
                        >
                          <RotateCcw className="h-3 w-3" />
                          Copy Global
                        </Button>
                      </div>
                      <div className="flex gap-2">
                        <Input
                          value={shopNewPhone}
                          onChange={(e) => setShopNewPhone(e.target.value)}
                          placeholder="e.g. +91 9876543210"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddShopPhone(currentShopName);
                            }
                          }}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => handleAddShopPhone(currentShopName)}
                        >
                          <Plus className="h-4 w-4" />
                          Add
                        </Button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(profile.phones ?? phones).map((ph) => (
                          <Badge
                            key={ph}
                            variant="secondary"
                            className="gap-1.5 px-3 py-1 text-xs"
                          >
                            <span>{ph}</span>
                            <button
                              type="button"
                              onClick={() =>
                                handleRemoveShopPhone(currentShopName, ph)
                              }
                              className="rounded-full p-0.5 text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#EF4444] cursor-pointer"
                              aria-label={`Remove ${ph}`}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <CardTitle>
                        {currentShopName} - Expense Categories
                      </CardTitle>
                      <CardDescription>
                        Custom expense categories for this shop.
                      </CardDescription>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        updateShopProfile(currentShopName, {
                          expense_categories: [...categories],
                        })
                      }
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Copy Global
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex gap-2">
                      <Input
                        value={shopNewCat}
                        onChange={(e) => setShopNewCat(e.target.value)}
                        placeholder="Add category for this shop"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddShopCategory(currentShopName);
                          }
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => handleAddShopCategory(currentShopName)}
                      >
                        <Plus className="h-4 w-4" />
                        Add
                      </Button>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {shopCats.map((cat) => (
                        <Badge
                          key={cat}
                          variant="secondary"
                          className="gap-1.5 px-3 py-1 text-xs"
                        >
                          <span>{cat}</span>
                          <button
                            type="button"
                            onClick={() =>
                              handleRemoveShopCategory(currentShopName, cat)
                            }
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
              </>
            );
          })()
        ) : (
          <>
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

                <div className="space-y-1.5">
                  <Label htmlFor="business-address">Business Address (Shown on all PDFs)</Label>
                  <Input
                    id="business-address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g. Shop 12, Textile Market, Ring Road, Surat"
                  />
                </div>

                <div className="space-y-2">
                  <Label>Mobile Numbers (Multiple allowed, shown on all PDFs)</Label>
                  <div className="flex gap-2">
                    <Input
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="e.g. +91 9876543210"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddPhone();
                        }
                      }}
                    />
                    <Button type="button" variant="outline" onClick={handleAddPhone}>
                      <Plus className="h-4 w-4" />
                      Add
                    </Button>
                  </div>
                  {phones.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {phones.map((ph) => (
                        <Badge
                          key={ph}
                          variant="secondary"
                          className="gap-1.5 px-3 py-1 text-xs"
                        >
                          <span>{ph}</span>
                          <button
                            type="button"
                            onClick={() => handleRemovePhone(ph)}
                            className="rounded-full p-0.5 text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#EF4444] cursor-pointer"
                            aria-label={`Remove ${ph}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  )}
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
              <CardHeader>
                <CardTitle>Shops</CardTitle>
                <CardDescription>
                  Manage your shops (e.g. Shop 1, Shop 2). Existing records default to the first shop.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-2">
                  <Input
                    value={newShop}
                    onChange={(e) => setNewShop(e.target.value)}
                    placeholder="Add shop (e.g. Bandra Shop)"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddShop();
                      }
                    }}
                  />
                  <Button type="button" variant="outline" onClick={handleAddShop}>
                    <Plus className="h-4 w-4" />
                    Add
                  </Button>
                </div>

                <div className="space-y-2.5">
                  {shops.map((shop, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <span className="w-16 shrink-0 text-xs font-medium text-[#64748B]">
                        Shop {index + 1}
                      </span>
                      <Input
                        value={shop}
                        onChange={(e) => handleUpdateShopName(index, e.target.value)}
                        placeholder={`Shop ${index + 1} Name`}
                        required
                      />
                      {shops.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => handleRemoveShop(index)}
                          className="shrink-0 text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#EF4444]"
                          aria-label={`Remove ${shop}`}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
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
          </>
        )}

        {selectedTab !== "global" && (
          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Settings"}
            </Button>
          </div>
        )}
      </form>
    </div>
  );
}
