import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  Download,
  FolderTree,
  LogOut,
  Package,
  RefreshCw,
  RotateCcw,
  Save,
  Settings as SettingsIcon,
  ShoppingCart,
  Users,
  Warehouse,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllBatched, fetchProductsWithDetails, productsQueryKey } from "@/lib/products";
import { variantsOf } from "@/lib/catalog";
import { logout } from "@/lib/auth-session";
import { useAppSettings, DEFAULT_SETTINGS } from "@/lib/settings";

export const Route = createFileRoute("/admin/settings")({
  component: AdminSettingsPage,
});

function escapeCsv(val: unknown): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadCsv(filename: string, rows: string[][]) {
  const csv = "\uFEFF" + rows.map((r) => r.map(escapeCsv).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function AdminSettingsPage() {
  const { settings, saveSettings, resetSettings } = useAppSettings();

  const [storeName, setStoreName] = useState(settings.storeName);
  const [tagline, setTagline] = useState(settings.tagline);
  const [supportPhone, setSupportPhone] = useState(settings.supportPhone);
  const [lowStockThreshold, setLowStockThreshold] = useState(
    String(settings.lowStockThreshold),
  );
  const [exportingOrders, setExportingOrders] = useState(false);

  const { data: products = [] } = useQuery({
    queryKey: productsQueryKey,
    queryFn: fetchProductsWithDetails,
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const threshold = Math.max(0, Number(lowStockThreshold) || 0);
    saveSettings({
      storeName: storeName.trim() || DEFAULT_SETTINGS.storeName,
      tagline: tagline.trim() || DEFAULT_SETTINGS.tagline,
      supportPhone: supportPhone.trim(),
      lowStockThreshold: threshold,
    });
    toast.success("সেটিংস সংরক্ষণ করা হয়েছে!");
  };

  const handleReset = () => {
    resetSettings();
    setStoreName(DEFAULT_SETTINGS.storeName);
    setTagline(DEFAULT_SETTINGS.tagline);
    setSupportPhone(DEFAULT_SETTINGS.supportPhone);
    setLowStockThreshold(String(DEFAULT_SETTINGS.lowStockThreshold));
    toast.info("ডিফল্ট সেটিংস ফিরিয়ে আনা হয়েছে");
  };

  const handleExportProducts = () => {
    if (products.length === 0) {
      toast.error("এক্সপোর্ট করার মতো কোনো পণ্য নেই");
      return;
    }
    const rows: string[][] = [["পণ্যের নাম", "ক্যাটাগরি", "ভ্যারিয়েন্ট / সাইজ", "মূল্য (৳)", "স্টক (পিস)"]];
    for (const p of products as any[]) {
      const catName = p.category?.name ?? "";
      const vars = variantsOf(p);
      for (const v of vars) {
        rows.push([
          p.name,
          catName,
          v.label,
          String(v.price ?? 0),
          String(v.stock ?? 0),
        ]);
      }
    }
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadCsv(`brahmaputra-products-${dateStr}.csv`, rows);
    toast.success("পণ্য ও স্টক তালিকা ডাউনলোড হয়েছে!");
  };

  const handleExportOrders = async () => {
    setExportingOrders(true);
    try {
      const list = await fetchAllBatched<any>((from, to) =>
        (supabase as any)
          .from("orders")
          .select("*, employees:employee_id(name)")
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to),
      );
      if (list.length === 0) {
        toast.error("এক্সপোর্ট করার মতো কোনো অর্ডার নেই");
        return;
      }
      const rows: string[][] = [
        ["তারিখ", "কাস্টমারের নাম", "মোবাইল", "ঠিকানা", "মোট বিল (৳)", "অবস্থা", "এমপ্লয়ী"],
      ];
      for (const o of list) {
        const addr = [o.village, o.thana, o.district].filter(Boolean).join(", ");
        const statusText =
          o.status === "completed"
            ? "সম্পন্ন"
            : o.notes?.includes("[RETURNED]")
              ? "রিটার্নকৃত"
              : "বাতিলকৃত";
        rows.push([
          new Date(o.created_at).toLocaleString("en-GB"),
          o.customer_name || "",
          o.phone || "",
          addr,
          String(o.total_amount ?? 0),
          statusText,
          o.employees?.name || "",
        ]);
      }
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadCsv(`brahmaputra-orders-${dateStr}.csv`, rows);
      toast.success("অর্ডার রিপোর্ট ডাউনলোড হয়েছে!");
    } catch {
      toast.error("অর্ডার রিপোর্ট ডাউনলোড করা যায়নি");
    } finally {
      setExportingOrders(false);
    }
  };

  const handleClearCache = async () => {
    try {
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update()));
      }
      toast.success("অ্যাপ ক্যাশ রিফ্রেশ করা হয়েছে, রিলোড হচ্ছে...");
      setTimeout(() => window.location.reload(), 600);
    } catch {
      window.location.reload();
    }
  };

  return (
    <div className="space-y-5 p-4 md:p-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold flex items-center gap-2">
          <SettingsIcon className="size-6 text-primary" />
          সেটিংস
        </h1>
        <p className="text-sm text-muted-foreground">
          দোকানের তথ্য, স্টক সতর্কতা, ডাটা ব্যাকআপ ও অ্যাপ সেটিংস
        </p>
      </div>

      {/* 1. Store & Stock Alert Settings */}
      <Card className="p-4 sm:p-5">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex items-center gap-2 border-b pb-2.5">
            <Building2 className="size-4 text-primary" />
            <h2 className="font-semibold text-sm">প্রতিষ্ঠানের তথ্য ও স্টক সতর্কতা</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="store-name">প্রতিষ্ঠানের নাম</Label>
              <Input
                id="store-name"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Brahmaputra Lifestyle"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="support-phone">যোগাযোগ নম্বর</Label>
              <Input
                id="support-phone"
                value={supportPhone}
                onChange={(e) => setSupportPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tagline">স্লোগান / ট্যাগলাইন</Label>
              <Input
                id="tagline"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Style for Life, Comfort for Home."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="low-stock">কম স্টক সতর্কতার সীমা (পিস)</Label>
              <Input
                id="low-stock"
                type="number"
                min={0}
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button type="submit" size="sm" className="gap-1.5">
              <Save className="size-4" />
              সংরক্ষণ করুন
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleReset}
              className="gap-1.5"
            >
              <RotateCcw className="size-3.5" />
              ডিফল্ট রিসেট
            </Button>
          </div>
        </form>
      </Card>

      {/* 2. Quick Management Links */}
      <Card className="p-4 sm:p-5 space-y-3">
        <h2 className="font-semibold text-sm border-b pb-2">ম্যানেজমেন্ট শর্টকাট</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <Button asChild variant="outline" className="justify-start gap-2 h-10">
            <Link to="/admin/products">
              <Package className="size-4 text-primary" />
              পণ্যসমূহ
            </Link>
          </Button>
          <Button asChild variant="outline" className="justify-start gap-2 h-10">
            <Link to="/admin/categories">
              <FolderTree className="size-4 text-primary" />
              ক্যাটাগরি
            </Link>
          </Button>
          <Button asChild variant="outline" className="justify-start gap-2 h-10">
            <Link to="/admin/orders">
              <ShoppingCart className="size-4 text-primary" />
              অর্ডারসমূহ
            </Link>
          </Button>
          <Button asChild variant="outline" className="justify-start gap-2 h-10">
            <Link to="/admin/employees">
              <Users className="size-4 text-primary" />
              এমপ্লয়ী অনুমোদন
            </Link>
          </Button>
          <Button asChild variant="outline" className="justify-start gap-2 h-10">
            <Link to="/admin/inventory">
              <Warehouse className="size-4 text-primary" />
              ইনভেন্টরি
            </Link>
          </Button>
        </div>
      </Card>

      {/* 3. Data Export / Backup */}
      <Card className="p-4 sm:p-5 space-y-3">
        <div className="border-b pb-2">
          <h2 className="font-semibold text-sm">ডাটা ব্যাকআপ ও এক্সপোর্ট (CSV / Excel)</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            যেকোনো সময় আপনার পণ্য, স্টক ও অর্ডারের হিসাব ফাইল হিসেবে ডাউনলোড করে রাখুন
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={handleExportProducts}
            className="gap-2"
          >
            <Download className="size-4 text-emerald-700" />
            পণ্য ও স্টক তালিকা (.CSV)
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={exportingOrders}
            onClick={handleExportOrders}
            className="gap-2"
          >
            <Download className="size-4 text-blue-700" />
            {exportingOrders ? "তৈরি হচ্ছে..." : "অর্ডার রিপোর্ট (.CSV)"}
          </Button>
        </div>
      </Card>

      {/* 4. App & Account */}
      <Card className="p-4 sm:p-5 space-y-3">
        <h2 className="font-semibold text-sm border-b pb-2">অ্যাপ ও অ্যাকাউন্ট</h2>
        <div className="flex flex-wrap gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={handleClearCache}
            className="gap-2"
          >
            <RefreshCw className="size-4 text-primary" />
            অ্যাপ ক্যাশ রিফ্রেশ করুন
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => logout()}
            className="gap-2 border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="size-4" />
            লগআউট
          </Button>
        </div>
      </Card>
    </div>
  );
}
