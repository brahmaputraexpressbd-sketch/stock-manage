import { useMemo, useState } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import {
  Search,
  Menu,
  Bell,
  Package,
  ShoppingCart,
  AlertTriangle,
  TrendingUp,
  Plus,
  FileText,
  Settings,
  Home,
  User,
  ShoppingBag,
  PackageOpen,
  ArrowLeft,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Calendar,
  MapPin,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/BrandLogo";
import { LowStockAlertDialog } from "@/components/LowStockAlertDialog";
import { ProductDialog } from "@/components/products/ProductDialog";
import { OrderEntryDialog } from "@/components/orders/OrderEntryDialog";
import { AdminLoginDialog } from "@/components/auth/AdminLoginDialog";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchProducts,
  formatNumber,
  formatTaka,
  productsQueryKey,
  resolveProductImages,
} from "@/lib/products";
import { totalStock, needsRestock, variantsOf } from "@/lib/catalog";
import { useAuthSession, logout } from "@/lib/auth-session";
import { categoriesQueryKey, ordersQueryKey, employeesQueryKey, type Category } from "@/lib/types";

const searchSchema = z.object({
  q: fallback(z.string(), "").default(""),
  cat: fallback(z.string(), "all").default("all"),
  page: fallback(z.number(), 1).default(1),
});

export const Route = createFileRoute("/")({
  validateSearch: zodValidator(searchSchema),
  head: () => ({
    meta: [
      { title: "ব্রহ্মপুত্র Express — স্মার্ট ইনভেন্টরি ও পণ্য" },
      {
        name: "description",
        content:
          "ব্রহ্মপুত্র Express — Style for Life, Comfort for Home. স্মার্ট ইনভেন্টরি ম্যানেজমেন্ট।",
      },
    ],
  }),
  component: BrahmaputraHome,
});

const MY_ORDERS_PAGE_SIZE = 15;

export function BrahmaputraHome() {
  const { session, isAdmin, userName } = useAuthSession();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/" });

  const [activeTab, setActiveTab] = useState<"home" | "products" | "my-orders">("home");
  const [myOrdersPage, setMyOrdersPage] = useState(1);
  const [myOrdersSearch, setMyOrdersSearch] = useState("");
  const [productDialogOpen, setProductDialogOpen] = useState(false);
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [adminLoginOpen, setAdminLoginOpen] = useState(false);
  const [lowStockOpen, setLowStockOpen] = useState(false);

  // Queries
  const { data: products = [], isLoading: loadingProducts, refetch } = useQuery({
    queryKey: productsQueryKey,
    queryFn: async () => {
      const [prodRes, varRes, catRes] = await Promise.all([
        (supabase as any).from("products").select("*").order("created_at", { ascending: false }),
        (supabase as any).from("product_variants").select("*"),
        (supabase as any).from("categories").select("*"),
      ]);

      if (prodRes.error) {
        return fetchProducts();
      }

      const rawProducts = (prodRes.data ?? []) as any[];
      const allVariants = (varRes.data ?? []) as any[];
      const allCategories = (catRes.data ?? []) as any[];

      const variantsByProduct = new Map<string, any[]>();
      for (const v of allVariants) {
        const list = variantsByProduct.get(v.product_id) ?? [];
        list.push(v);
        variantsByProduct.set(v.product_id, list);
      }

      const categoriesById = new Map<string, any>();
      for (const c of allCategories) {
        categoriesById.set(c.id, c);
      }

      const enriched = rawProducts.map((p) => ({
        ...p,
        variants: variantsByProduct.get(p.id) ?? [],
        category: p.category_id ? (categoriesById.get(p.category_id) ?? null) : null,
      }));

      return resolveProductImages(enriched);
    },
  });

  const { data: categories = [] } = useQuery({
    queryKey: categoriesQueryKey,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("categories")
        .select("*")
        .order("sort_order", { ascending: true });
      if (error) return [];
      return (data ?? []) as Category[];
    },
  });

  const { data: orders = [] } = useQuery({
    queryKey: [...ordersQueryKey, isAdmin ? "all" : session?.employeeDbId ?? "none"],
    queryFn: async () => {
      if (!isAdmin && !session?.employeeDbId) return [];
      let q = (supabase as any).from("orders").select("id, total_amount, created_at");
      if (!isAdmin && session?.employeeDbId) {
        q = q.eq("employee_id", session.employeeDbId);
      }
      const { data, error } = await q;
      if (error) return [];
      return data ?? [];
    },
  });

  const { data: myOrdersResult, isLoading: loadingMyOrders } = useQuery({
    queryKey: [...ordersQueryKey, "my-orders", session?.employeeDbId, myOrdersPage, myOrdersSearch.trim()],
    enabled: activeTab === "my-orders" && Boolean(session?.employeeDbId || isAdmin),
    queryFn: async () => {
      const from = (myOrdersPage - 1) * MY_ORDERS_PAGE_SIZE;
      const to = from + MY_ORDERS_PAGE_SIZE - 1;
      const qText = myOrdersSearch.trim();

      let q = (supabase as any)
        .from("orders")
        .select(
          `
          *,
          items:order_items(
            id, quantity, unit_price,
            product:product_id(name),
            variant:variant_id(size_label)
          )
        `,
          { count: "exact" },
        )
        .order("created_at", { ascending: false })
        .range(from, to);

      if (!isAdmin && session?.employeeDbId) {
        q = q.eq("employee_id", session.employeeDbId);
      }
      if (qText) {
        q = q.or(`customer_name.ilike.%${qText}%,order_number.ilike.%${qText}%`);
      }

      const { data, error, count } = await q;
      if (error) throw error;
      return { rows: (data ?? []) as any[], totalCount: count ?? 0 };
    },
  });

  const myOrders = myOrdersResult?.rows ?? [];
  const myOrdersTotalCount = myOrdersResult?.totalCount ?? 0;
  const myOrdersTotalPages = Math.max(1, Math.ceil(myOrdersTotalCount / MY_ORDERS_PAGE_SIZE));

  const { data: pendingEmployees = [] } = useQuery({
    queryKey: [...employeesQueryKey, "pending"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("employees")
        .select("*")
        .eq("status", "pending")
        .order("created_at", { ascending: false });
      if (error) return [];
      return data ?? [];
    },
    enabled: isAdmin,
    refetchInterval: 15000,
  });

  // Calculations
  const today = new Date().toISOString().slice(0, 10);
  const todaySalesCount = orders.filter(
    (o: any) => o.created_at?.slice(0, 10) === today,
  ).length;
  const totalSalesRevenue = orders.reduce(
    (sum: number, o: any) => sum + Number(o.total_amount || 0),
    0,
  );
  const lowStockProducts = useMemo(
    () => products.filter(needsRestock),
    [products],
  );
  const lowStockCount = lowStockProducts.length;
  const totalAlertCount = lowStockCount + (isAdmin ? pendingEmployees.length : 0);

  // Bedsheet stock breakdown: কোল সহ vs কোল ছাড়া
  const bedsheetStockSummary = useMemo(() => {
    let kolSoho = 0;
    let kolChara = 0;
    let hasBedsheetVariants = false;

    for (const p of products as any[]) {
      if (p.variants && p.variants.length > 0) {
        for (const v of p.variants) {
          const label = (v.size_label || "").trim();
          if (label.includes("কোল সহ")) {
            kolSoho += Number(v.stock || 0);
            hasBedsheetVariants = true;
          } else if (label.includes("কোল ছাড়া")) {
            kolChara += Number(v.stock || 0);
            hasBedsheetVariants = true;
          }
        }
      } else if (p.price_no_kol != null) {
        kolSoho += Number(p.stock || 0);
        kolChara += Number(p.stock_no_kol || 0);
        hasBedsheetVariants = true;
      }
    }

    return { kolSoho, kolChara, hasBedsheetVariants };
  }, [products]);

  // Pick a featured product image for the home hero banner if available
  const heroImageSrc = useMemo(() => {
    const withImage = products.find((p: any) => p.imageSrc || p.thumbSrc);
    return withImage ? (withImage.imageSrc ?? withImage.thumbSrc) : null;
  }, [products]);

  // Filter products by search & category
  const query = search.q.trim().toLowerCase();
  const selectedCat = search.cat;

  const filteredProducts = useMemo(() => {
    return products.filter((p: any) => {
      const matchesSearch = !query || p.name.toLowerCase().includes(query);
      const matchesCat =
        selectedCat === "all" ||
        p.category_id === selectedCat ||
        p.category?.slug === selectedCat ||
        (selectedCat === "bedsheet" && p.name.includes("বেডশিট"));
      return matchesSearch && matchesCat;
    });
  }, [products, query, selectedCat]);

  const openProductsTab = () => {
    setActiveTab("products");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="mx-auto min-h-screen max-w-md bg-[#F7F5EE] text-slate-800 pb-24 shadow-2xl relative font-sans">
      {/* 1. Top App Bar - Deep Forest Green matching mockup */}
      <header className="sticky top-0 z-30 bg-[#0B462B] px-4 py-3 text-white shadow-md">
        <div className="flex items-center justify-between">
          {activeTab === "products" || activeTab === "my-orders" ? (
            <button
              type="button"
              onClick={() => setActiveTab("home")}
              className="rounded-full p-1.5 hover:bg-white/10 transition"
              aria-label="হোমে ফিরে যান"
            >
              <ArrowLeft className="size-5 text-white" />
            </button>
          ) : isAdmin ? (
            <button
              type="button"
              className="rounded-full p-1.5 hover:bg-white/10 transition"
              onClick={() => navigate({ to: "/admin" })}
              title="অ্যাডমিন প্যানেল"
              aria-label="মেনু"
            >
              <Menu className="size-6 text-emerald-100" />
            </button>
          ) : (
            <div className="size-9" aria-hidden="true" />
          )}

          {activeTab === "products" ? (
            <h1 className="font-display text-lg font-bold tracking-tight text-white">
              পণ্য তালিকা
            </h1>
          ) : activeTab === "my-orders" ? (
            <h1 className="font-display text-lg font-bold tracking-tight text-white">
              আমার অর্ডার
            </h1>
          ) : (
            <BrandLogo size="md" />
          )}

          {/* Bell with Low Stock Count */}
          <button
            type="button"
            onClick={() => setLowStockOpen(true)}
            className="relative rounded-full p-1.5 hover:bg-white/10 transition"
            aria-label="কম স্টকের সতর্কতা"
          >
            <Bell className="size-5 text-emerald-100" />
            {totalAlertCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex min-w-4 h-4 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white shadow">
                {formatNumber(totalAlertCount)}
              </span>
            )}
          </button>
        </div>
      </header>

      {activeTab === "home" ? (
        /* ==================== SCREEN 1: HOME DASHBOARD ==================== */
        <div className="p-4 space-y-4">
          {/* Welcome Profile Greeting Row (on warm cream background as in mockup) */}
          <section className="flex items-center justify-between px-1 pt-0.5">
            <div className="flex items-center gap-3">
              <div className="size-12 rounded-full bg-[#E6ECE6] border-2 border-[#0B462B]/20 flex items-center justify-center overflow-hidden shadow-xs">
                <span className="text-2xl" aria-hidden="true">
                  🌿
                </span>
              </div>
              <div>
                <p className="text-xs text-slate-500 leading-tight">স্বাগতম,</p>
                <h2 className="text-lg font-bold text-slate-900 leading-tight">
                  {userName || (isAdmin ? "Admin" : "ব্যবহারকারী")}
                </h2>
                <p className="text-[11px] text-slate-500">Today&apos;s Overview</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {isAdmin && (
                <Button
                  asChild
                  size="sm"
                  className="h-8 text-xs bg-[#0B462B] hover:bg-[#135D3A] text-white rounded-full px-3 shadow-xs"
                >
                  <Link to="/admin">ড্যাশবোর্ড</Link>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => logout()}
                title="লগআউট"
                aria-label="লগআউট"
                className="h-8 px-2.5 text-xs border-rose-200 bg-white text-rose-600 hover:bg-rose-50 hover:text-rose-700 rounded-full gap-1"
              >
                <LogOut className="size-3.5" />
                <span>লগআউট</span>
              </Button>
            </div>
          </section>

          {/* Pending Employee Request Alert Banner for Admin */}
          {isAdmin && pendingEmployees.length > 0 && (
            <Link
              to="/admin/employees"
              className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300/80 bg-amber-50 px-3.5 py-2.5 text-xs shadow-2xs hover:bg-amber-100/80 transition"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white font-bold text-[11px]">
                  {formatNumber(pendingEmployees.length)}
                </span>
                <span className="font-semibold text-amber-950 truncate">
                  নতুন এমপ্লয়ী অনুমোদনের অপেক্ষায়
                </span>
              </div>
              <span className="shrink-0 font-bold text-[#0B462B]">দেখুন →</span>
            </Link>
          )}

          {/* 2x2 Metric Stats Grid (Icon on left, text on right — exact mockup layout) */}
          <section className="grid grid-cols-2 gap-3">
            {/* Card 1: মোট পণ্য */}
            <button
              type="button"
              onClick={openProductsTab}
              className="bg-white rounded-2xl p-3.5 shadow-card border border-[#EAE6DA] flex items-center gap-3 text-left hover:border-[#0B462B]/30 transition"
            >
              <div className="size-11 shrink-0 rounded-xl bg-[#FDF4E3] text-[#B87A1E] flex items-center justify-center">
                <Package className="size-6" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 truncate">
                  মোট পণ্য
                </p>
                <p className="text-xl font-bold text-slate-900 tabular-nums leading-tight mt-0.5">
                  {formatNumber(products.length)}
                </p>
              </div>
            </button>

            {/* Card 2: আজকের বিক্রি */}
            <button
              type="button"
              onClick={() => {
                if (isAdmin) navigate({ to: "/admin/orders" });
                else setActiveTab("my-orders");
              }}
              className="bg-white rounded-2xl p-3.5 shadow-card border border-[#EAE6DA] flex items-center gap-3 text-left hover:border-[#0B462B]/30 transition"
            >
              <div className="size-11 shrink-0 rounded-xl bg-[#EAF4EE] text-[#0B462B] flex items-center justify-center">
                <ShoppingCart className="size-6" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 truncate">
                  আজকের বিক্রি
                </p>
                <p className="text-xl font-bold text-slate-900 tabular-nums leading-tight mt-0.5">
                  {formatNumber(todaySalesCount)}
                </p>
              </div>
            </button>

            {/* Card 3: কম স্টক */}
            <button
              type="button"
              onClick={() => setLowStockOpen(true)}
              className="bg-white rounded-2xl p-3.5 shadow-card border border-[#EAE6DA] flex items-center gap-3 text-left hover:border-rose-300 transition"
            >
              <div className="size-11 shrink-0 rounded-xl bg-[#FEECEB] text-[#DC2626] flex items-center justify-center">
                <AlertTriangle className="size-6" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 truncate">
                  কম স্টক
                </p>
                <p className="text-xl font-bold text-[#DC2626] tabular-nums leading-tight mt-0.5">
                  {formatNumber(lowStockCount)}
                </p>
              </div>
            </button>

            {/* Card 4: মোট বিক্রি */}
            <button
              type="button"
              onClick={() => {
                if (isAdmin) navigate({ to: "/admin/orders" });
                else setActiveTab("my-orders");
              }}
              className="bg-white rounded-2xl p-3.5 shadow-card border border-[#EAE6DA] flex items-center gap-3 text-left hover:border-[#0B462B]/30 transition"
            >
              <div className="size-11 shrink-0 rounded-xl bg-[#EAF4EE] text-[#16794B] flex items-center justify-center">
                <TrendingUp className="size-6" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 truncate">
                  মোট বিক্রি
                </p>
                <p className="text-base font-bold text-slate-900 tabular-nums truncate leading-tight mt-0.5">
                  {formatTaka(totalSalesRevenue)}
                </p>
              </div>
            </button>
          </section>

          {/* Bedsheet Stock Summary: কোল সহ vs কোল ছাড়া */}
          {bedsheetStockSummary.hasBedsheetVariants && (
            <section className="grid grid-cols-2 gap-2.5">
              <div className="bg-white rounded-2xl px-3.5 py-2.5 border border-[#EAE6DA] shadow-card flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">কোল সহ</span>
                <span className="text-sm font-bold text-[#0B462B] tabular-nums">
                  {formatNumber(bedsheetStockSummary.kolSoho)} পিস
                </span>
              </div>
              <div className="bg-white rounded-2xl px-3.5 py-2.5 border border-[#EAE6DA] shadow-card flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">কোল ছাড়া</span>
                <span className="text-sm font-bold text-[#B87A1E] tabular-nums">
                  {formatNumber(bedsheetStockSummary.kolChara)} পিস
                </span>
              </div>
            </section>
          )}

          {/* দ্রুত অ্যাক্সেস (Quick Access — 4 Tiles for Admin, 2 Tiles for Employee) */}
          <section className="space-y-2.5 pt-1">
            <h3 className="text-sm font-bold text-slate-800 px-0.5">
              দ্রুত অ্যাক্সেস
            </h3>
            <div className={`grid gap-2.5 ${isAdmin ? "grid-cols-4" : "grid-cols-2"}`}>
              <button
                type="button"
                onClick={openProductsTab}
                className="flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 bg-white rounded-2xl border border-[#EAE6DA] shadow-card hover:border-[#0B462B]/40 transition text-center"
              >
                <div className="size-10 rounded-xl bg-[#F3F6F4] text-[#0B462B] flex items-center justify-center">
                  <Package className="size-5" />
                </div>
                <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                  পণ্য দেখুন
                </span>
              </button>

              {isAdmin ? (
                <>
                  <button
                    type="button"
                    onClick={() => setProductDialogOpen(true)}
                    className="flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 bg-white rounded-2xl border border-[#EAE6DA] shadow-card hover:border-[#0B462B]/40 transition text-center"
                  >
                    <div className="size-10 rounded-xl bg-[#F3F6F4] text-[#0B462B] flex items-center justify-center">
                      <Plus className="size-5 stroke-[2.5]" />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                      নতুন পণ্য
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate({ to: "/admin/orders" })}
                    className="flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 bg-white rounded-2xl border border-[#EAE6DA] shadow-card hover:border-[#0B462B]/40 transition text-center"
                  >
                    <div className="size-10 rounded-xl bg-[#F3F6F4] text-[#0B462B] flex items-center justify-center">
                      <FileText className="size-5" />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                      বিক্রির রিপোর্ট
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate({ to: "/admin" })}
                    className="flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 bg-white rounded-2xl border border-[#EAE6DA] shadow-card hover:border-[#0B462B]/40 transition text-center"
                  >
                    <div className="size-10 rounded-xl bg-[#F3F6F4] text-[#0B462B] flex items-center justify-center">
                      <Settings className="size-5" />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                      সেটিংস
                    </span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setOrderDialogOpen(true)}
                  className="flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 bg-white rounded-2xl border border-[#EAE6DA] shadow-card hover:border-[#0B462B]/40 transition text-center"
                >
                  <div className="size-10 rounded-xl bg-[#F3F6F4] text-[#0B462B] flex items-center justify-center">
                    <ShoppingCart className="size-5" />
                  </div>
                  <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                    অর্ডার এন্ট্রি
                  </span>
                </button>
              )}
            </div>
          </section>

          {/* Promotional Hero Banner matching mockup ("আরও সুন্দর আপনার ঘর" + "Brahmaputra Express") */}
          <section
            onClick={openProductsTab}
            className="relative h-36 cursor-pointer overflow-hidden rounded-2xl bg-gradient-to-r from-[#173E2B] via-[#0B462B] to-[#1D6342] text-white shadow-md border border-[#0B462B]/20"
          >
            {heroImageSrc && (
              <img
                src={heroImageSrc}
                alt="ব্রহ্মপুত্র Express কালেকশন"
                className="absolute inset-y-0 left-0 h-full w-3/5 object-cover opacity-85"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-black/15 via-[#0B462B]/75 to-[#0B462B]" />
            <div className="relative z-10 flex h-full flex-col items-end justify-center px-5 text-right">
              <h3 className="font-display text-xl font-bold leading-snug text-white drop-shadow">
                আরও সুন্দর
                <br />
                আপনার ঘর
              </h3>
              <span className="mt-2 inline-flex items-center rounded-full bg-[#C69749] px-3 py-1 text-[11px] font-bold text-[#1B1914] shadow">
                Brahmaputra Express
              </span>
            </div>
          </section>

          {/* Quick Preview of Latest Products + Order CTA */}
          <section className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-sm font-bold text-slate-800">সাম্প্রতিক পণ্য</h3>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px] font-semibold text-[#0B462B] border-[#0B462B]/30 bg-white hover:bg-emerald-50 rounded-full px-2.5"
                  onClick={() => setOrderDialogOpen(true)}
                >
                  <ShoppingBag className="size-3 mr-1" />
                  অর্ডার নিন
                </Button>
                <button
                  type="button"
                  onClick={openProductsTab}
                  className="text-xs font-bold text-[#0B462B] hover:underline"
                >
                  সব দেখুন →
                </button>
              </div>
            </div>

            {loadingProducts ? (
              <div className="grid grid-cols-2 gap-3">
                {[1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-48 rounded-2xl bg-white/70 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {products.slice(0, 4).map((p: any) => (
                  <ProductGridCard key={p.id} product={p} />
                ))}
              </div>
            )}
          </section>
        </div>
      ) : activeTab === "products" ? (
        /* ==================== SCREEN 2: PRODUCT LIST (পণ্য তালিকা) ==================== */
        <div className="p-4 space-y-3.5">
          {/* Search bar */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search.q}
              onChange={(e) =>
                navigate({
                  search: (prev) => ({ ...prev, q: e.target.value, page: 1 }),
                  replace: true,
                })
              }
              placeholder="পণ্য খুঁজুন..."
              className="h-11 rounded-xl bg-white pl-10 pr-4 text-sm border-[#E5E1D5] shadow-2xs focus-visible:ring-[#0B462B]"
            />
          </div>

          {/* Category Filter Pills (সব, বেডশিট, কুইল্ট, নারী পোষাক...) */}
          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            <button
              type="button"
              onClick={() =>
                navigate({
                  search: (prev) => ({ ...prev, cat: "all", page: 1 }),
                  replace: true,
                })
              }
              className={`rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                selectedCat === "all"
                  ? "bg-[#0B462B] text-white shadow-xs"
                  : "bg-white text-slate-600 border border-[#E5E1D5] hover:border-slate-300"
              }`}
            >
              সব
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() =>
                  navigate({
                    search: (prev) => ({ ...prev, cat: c.slug, page: 1 }),
                    replace: true,
                  })
                }
                className={`rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  selectedCat === c.slug
                    ? "bg-[#0B462B] text-white shadow-xs"
                    : "bg-white text-slate-600 border border-[#E5E1D5] hover:border-slate-300"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          {/* Bedsheet Stock Breakdown Bar in Product List */}
          {bedsheetStockSummary.hasBedsheetVariants && (
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-white rounded-xl px-3 py-2 border border-[#EAE6DA] flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600">মোট কোল সহ:</span>
                <span className="font-bold text-[#0B462B] tabular-nums">
                  {formatNumber(bedsheetStockSummary.kolSoho)} পিস
                </span>
              </div>
              <div className="bg-white rounded-xl px-3 py-2 border border-[#EAE6DA] flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600">মোট কোল ছাড়া:</span>
                <span className="font-bold text-[#B87A1E] tabular-nums">
                  {formatNumber(bedsheetStockSummary.kolChara)} পিস
                </span>
              </div>
            </div>
          )}

          {/* 2-Column Product Grid */}
          {loadingProducts ? (
            <div className="grid grid-cols-2 gap-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                  key={i}
                  className="h-56 rounded-2xl bg-white/70 animate-pulse"
                />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-slate-500 bg-white rounded-2xl border border-dashed border-[#D6D1C2] p-6">
              <PackageOpen className="size-12 text-slate-300 mb-2" />
              <p className="font-semibold text-slate-700">
                কোনো পণ্য পাওয়া যায়নি
              </p>
              <p className="text-xs text-slate-400 mt-1">
                অন্য ক্যাটাগরি বা নামে অনুসন্ধান করুন
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {filteredProducts.map((p: any) => (
                <ProductGridCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </div>
      ) : (
        /* ==================== SCREEN 3: MY ORDERS (EMPLOYEE) ==================== */
        <div className="p-4 space-y-3.5">
          <div className="flex items-center justify-between bg-white rounded-2xl p-3.5 border border-[#EAE6DA] shadow-card">
            <div>
              <p className="text-xs text-slate-500">আপনার মোট এন্ট্রি করা অর্ডার</p>
              <p className="text-xl font-bold text-[#0B462B] tabular-nums">
                {formatNumber(myOrdersTotalCount)} টি
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => setOrderDialogOpen(true)}
              className="h-9 rounded-xl bg-[#0B462B] hover:bg-[#135F3B] text-white text-xs font-semibold gap-1"
            >
              <Plus className="size-4" />
              নতুন অর্ডার
            </Button>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={myOrdersSearch}
              onChange={(e) => {
                setMyOrdersSearch(e.target.value);
                setMyOrdersPage(1);
              }}
              placeholder="কাস্টমার বা অর্ডার নং খুঁজুন..."
              className="h-10 rounded-2xl bg-white pl-10 pr-4 text-sm border-[#E5E1D5] shadow-card"
            />
          </div>

          {loadingMyOrders ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-28 rounded-2xl bg-white/70 animate-pulse" />
              ))}
            </div>
          ) : myOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-slate-500 bg-white rounded-2xl border border-dashed border-[#D6D1C2] p-6">
              <ShoppingCart className="size-10 text-slate-300 mb-2" />
              <p className="font-semibold text-slate-700">এখনো কোনো অর্ডার নেই</p>
              <p className="text-xs text-slate-400 mt-1">নতুন অর্ডার এন্ট্রি করলে এখানে দেখাবে</p>
            </div>
          ) : (
            <div className="space-y-3">
              {myOrders.map((order: any) => (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl p-3.5 border border-[#EAE6DA] shadow-card space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#0B462B] bg-[#EAF4EE] px-2 py-0.5 rounded">
                        {order.order_number || "অর্ডার"}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          order.status === "completed"
                            ? "bg-[#15803D] text-white"
                            : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {order.status === "completed" ? "সম্পন্ন" : "বাতিলকৃত"}
                      </span>
                    </div>
                    <span className="flex items-center gap-1 text-[10px] text-slate-400">
                      <Calendar className="size-3" />
                      {new Date(order.created_at).toLocaleDateString("bn-BD")}
                    </span>
                  </div>

                  <div>
                    <p className="font-bold text-sm text-slate-900">{order.customer_name}</p>
                    {(order.village || order.thana || order.district) && (
                      <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                        <MapPin className="size-3 shrink-0" />
                        {[order.village, order.thana, order.district].filter(Boolean).join(", ")}
                      </p>
                    )}
                  </div>

                  {order.items && order.items.length > 0 && (
                    <div className="bg-[#F7F5EE] rounded-xl p-2 text-[11px] space-y-1">
                      {order.items.map((it: any) => (
                        <div key={it.id} className="flex justify-between gap-2">
                          <span className="truncate text-slate-700">
                            • {it.product?.name || "পণ্য"}{" "}
                            {it.variant?.size_label ? `(${it.variant.size_label})` : ""}
                          </span>
                          <span className="shrink-0 font-semibold text-slate-800 tabular-nums">
                            {formatNumber(it.quantity)} × {formatTaka(it.unit_price)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <span className="text-slate-500">মোট বিল</span>
                    <span className="font-bold text-sm text-[#0B462B] tabular-nums">
                      {formatTaka(Number(order.total_amount || 0))}
                    </span>
                  </div>
                </div>
              ))}

              {myOrdersTotalPages > 1 && (
                <div className="flex items-center justify-between pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={myOrdersPage <= 1}
                    onClick={() => {
                      setMyOrdersPage((p) => Math.max(1, p - 1));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="h-8 text-xs bg-white"
                  >
                    <ChevronLeft className="size-3.5 mr-1" />
                    আগের
                  </Button>
                  <span className="text-xs font-semibold text-slate-600 tabular-nums">
                    পৃষ্ঠা {formatNumber(myOrdersPage)} / {formatNumber(myOrdersTotalPages)}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={myOrdersPage >= myOrdersTotalPages}
                    onClick={() => {
                      setMyOrdersPage((p) => Math.min(myOrdersTotalPages, p + 1));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="h-8 text-xs bg-white"
                  >
                    পরের
                    <ChevronRight className="size-3.5 ml-1" />
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Bottom Navigation Bar (5 Tabs for Admin, 4 Tabs for Employee) */}
      <nav
        aria-label="প্রধান নেভিগেশন"
        className={`fixed inset-x-0 bottom-0 z-40 max-w-md mx-auto bg-white border-t border-[#E5E1D5] px-3 py-2 grid items-center shadow-[0_-4px_16px_rgba(0,0,0,0.06)] ${
          isAdmin ? "grid-cols-5" : "grid-cols-4"
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setActiveTab("home");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className={`flex flex-col items-center gap-0.5 text-[11px] font-semibold transition ${
            activeTab === "home"
              ? "text-[#0B462B]"
              : "text-slate-400 hover:text-slate-600"
          }`}
        >
          <Home className="size-5" />
          <span>হোম</span>
        </button>

        <button
          type="button"
          onClick={openProductsTab}
          className={`flex flex-col items-center gap-0.5 text-[11px] font-semibold transition ${
            activeTab === "products"
              ? "text-[#0B462B]"
              : "text-slate-400 hover:text-slate-600"
          }`}
        >
          <Package className="size-5" />
          <span>পণ্য</span>
        </button>

        <button
          type="button"
          onClick={() => setOrderDialogOpen(true)}
          className="flex flex-col items-center gap-0.5 text-[11px] font-semibold text-slate-400 hover:text-[#0B462B] transition"
        >
          <TrendingUp className="size-5" />
          <span>বিক্রি</span>
        </button>

        {isAdmin ? (
          <>
            <button
              type="button"
              onClick={() => navigate({ to: "/admin/orders" })}
              className="flex flex-col items-center gap-0.5 text-[11px] font-semibold text-slate-400 hover:text-[#0B462B] transition"
            >
              <FileText className="size-5" />
              <span>রিপোর্ট</span>
            </button>

            <button
              type="button"
              onClick={() => navigate({ to: "/admin" })}
              className="flex flex-col items-center gap-0.5 text-[11px] font-semibold text-slate-400 hover:text-[#0B462B] transition"
            >
              <User className="size-5" />
              <span>প্রোফাইল</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => {
              setActiveTab("my-orders");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className={`flex flex-col items-center gap-0.5 text-[11px] font-semibold transition ${
              activeTab === "my-orders"
                ? "text-[#0B462B]"
                : "text-slate-400 hover:text-[#0B462B]"
            }`}
          >
            <FileText className="size-5" />
            <span>আমার অর্ডার</span>
          </button>
        )}
      </nav>

      {/* Dialogs */}
      <LowStockAlertDialog
        open={lowStockOpen}
        onOpenChange={setLowStockOpen}
        lowStockProducts={lowStockProducts}
        pendingEmployees={pendingEmployees}
        isAdmin={isAdmin}
        onRequireAdmin={() => setAdminLoginOpen(true)}
      />
      <OrderEntryDialog
        open={orderDialogOpen}
        onOpenChange={setOrderDialogOpen}
      />
      <ProductDialog
        open={productDialogOpen}
        onOpenChange={setProductDialogOpen}
        product={null}
        onSaved={refetch}
      />
      <AdminLoginDialog
        open={adminLoginOpen}
        onOpenChange={setAdminLoginOpen}
      />
    </div>
  );
}

function ProductGridCard({ product: p }: { product: any }) {
  const variants = variantsOf(p);
  const imgSrc = p.thumbSrc ?? p.imageSrc;

  return (
    <Link
      to="/products/$id"
      params={{ id: p.id }}
      className="group bg-white rounded-2xl overflow-hidden border border-[#EAE6DA] shadow-card hover:shadow-md transition flex flex-col justify-between"
    >
      {/* Image */}
      <div className="relative aspect-[4/3] w-full bg-[#F2EFE6] overflow-hidden">
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={p.name}
            className="size-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />
        ) : (
          <div className="size-full flex items-center justify-center text-4xl">
            🛍️
          </div>
        )}
      </div>

      {/* Details */}
      <div className="p-2.5 flex-1 flex flex-col justify-between space-y-1.5">
        <h4 className="font-bold text-xs text-slate-800 line-clamp-1 leading-tight group-hover:text-[#0B462B] transition">
          {p.name}
        </h4>

        <div className="space-y-1 pt-0.5">
          {variants.slice(0, 3).map((v) => {
            const vStock = Number(v.stock || 0);
            return (
              <div key={v.key} className="flex items-center justify-between gap-1 text-[11px]">
                <span className="truncate text-slate-600 font-medium">
                  {v.label}:{" "}
                  <strong className="text-slate-900 tabular-nums">
                    {formatTaka(Number(v.price || 0))}
                  </strong>
                </span>
                <span
                  className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded tabular-nums ${
                    vStock <= 0
                      ? "bg-[#DC2626] text-white"
                      : vStock <= 5
                        ? "bg-amber-500 text-white"
                        : "bg-[#16794B] text-white"
                  }`}
                >
                  {formatNumber(vStock)}
                </span>
              </div>
            );
          })}
          {variants.length > 3 && (
            <p className="text-[10px] font-semibold text-[#0B462B]">
              +{formatNumber(variants.length - 3)}টি আরও সাইজ
            </p>
          )}
        </div>
      </div>
    </Link>
  );
}

export default BrahmaputraHome;
