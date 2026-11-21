import { useMemo, useRef, useState } from "react";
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
  BarChart3,
  Settings,
  Home,
  User,
  ShoppingBag,
  PackageOpen,
  ArrowRight,
  ShieldCheck,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductDialog } from "@/components/products/ProductDialog";
import { OrderEntryDialog } from "@/components/orders/OrderEntryDialog";
import { AdminLoginDialog } from "@/components/auth/AdminLoginDialog";
import { supabase } from "@/integrations/supabase/client";
import { fetchProducts, formatNumber, formatTaka, productsQueryKey, type Product } from "@/lib/products";
import { totalStock, needsRestock } from "@/lib/catalog";
import { useAuthSession, logout } from "@/lib/auth-session";
import { categoriesQueryKey, ordersQueryKey, type Category } from "@/lib/types";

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
        content: "ব্রহ্মপুত্র Express — Style for Life, Comfort for Home. স্মার্ট ইনভেন্টরি ম্যানেজমেন্ট।",
      },
    ],
  }),
  component: BrahmaputraHome,
});

export function BrahmaputraHome() {
  const { session, isAdmin, userName } = useAuthSession();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/" });

  const [activeTab, setActiveTab] = useState<"home" | "products">("home");
  const [productDialogOpen, setProductDialogOpen] = useState(false);
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [adminLoginOpen, setAdminLoginOpen] = useState(false);

  // Queries
  const { data: products = [], isLoading: loadingProducts, refetch } = useQuery({
    queryKey: productsQueryKey,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("products")
        .select(`
          *,
          category:category_id(*),
          variants:product_variants(*)
        `)
        .order("created_at", { ascending: false });
      if (error) {
        // Fallback to basic fetch
        return fetchProducts();
      }
      return data ?? [];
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
    queryKey: ordersQueryKey,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("orders")
        .select("id, total_amount, created_at");
      if (error) return [];
      return data ?? [];
    },
  });

  // Calculations
  const today = new Date().toISOString().slice(0, 10);
  const todaySalesCount = orders.filter((o: any) => o.created_at?.slice(0, 10) === today).length;
  const totalSalesRevenue = orders.reduce((sum: number, o: any) => sum + Number(o.total_amount || 0), 0);
  const lowStockCount = products.filter(needsRestock).length;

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

  return (
    <div className="mx-auto min-h-screen max-w-md bg-[#f6f9f7] text-slate-800 pb-24 shadow-2xl relative font-sans">
      {/* 1. Top App Bar - Deep Green as in mockup */}
      <header className="sticky top-0 z-30 bg-[#0d4a2d] px-4 py-3.5 text-white shadow-md">
        <div className="flex items-center justify-between">
          <button
            type="button"
            className="rounded-full p-1.5 hover:bg-white/10 transition"
            onClick={() => {
              if (isAdmin) navigate({ to: "/admin" });
              else setAdminLoginOpen(true);
            }}
            title={isAdmin ? "অ্যাডমিন প্যানেল" : "মেনু"}
          >
            <Menu className="size-6 text-emerald-100" />
          </button>

          {/* Logo */}
          <div className="flex items-center gap-1.5">
            <span className="text-xl">🌿</span>
            <div className="text-center">
              <h1 className="font-display text-xl font-bold tracking-tight text-white flex items-center gap-1">
                <span>ব্রহ্মপুত্র</span>
                <span className="text-xs uppercase bg-[#d97706] text-white px-1.5 py-0.2 rounded font-sans font-bold">
                  Express
                </span>
              </h1>
              <p className="text-[9px] text-emerald-200 tracking-wider">
                Style for Life, Comfort for Home.
              </p>
            </div>
          </div>

          {/* Bell / Status */}
          <button
            type="button"
            onClick={() => setActiveTab("products")}
            className="relative rounded-full p-1.5 hover:bg-white/10 transition"
          >
            <Bell className="size-5 text-emerald-100" />
            {lowStockCount > 0 && (
              <span className="absolute top-1 right-1 flex size-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex size-2.5 rounded-full bg-amber-500" />
              </span>
            )}
          </button>
        </div>
      </header>

      {/* 2. Welcome Profile Greeting */}
      <div className="bg-[#0d4a2d] px-4 pb-5 pt-1 text-white rounded-b-3xl shadow-sm">
        <div className="flex items-center justify-between bg-white/10 backdrop-blur-md rounded-2xl p-3 border border-white/15">
          <div className="flex items-center gap-3">
            <div className="size-11 rounded-full bg-[#1b6b44] border-2 border-emerald-300/40 flex items-center justify-center text-xl overflow-hidden shadow-inner">
              🪴
            </div>
            <div>
              <p className="text-xs text-emerald-200">স্বাগতম,</p>
              <h2 className="text-base font-bold text-white leading-tight">
                {userName || "ব্যবহারকারী"} {isAdmin && <span className="text-xs text-amber-300 font-semibold">(Admin)</span>}
              </h2>
              <p className="text-[10px] text-emerald-300/80">Today's Overview</p>
            </div>
          </div>

          <div className="text-right">
            {isAdmin ? (
              <Button
                asChild
                size="sm"
                className="h-7 text-xs bg-emerald-500 hover:bg-emerald-600 text-white rounded-full px-3 shadow"
              >
                <Link to="/admin">ড্যাশবোর্ড</Link>
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setAdminLoginOpen(true)}
                className="h-7 text-xs border-emerald-300/30 bg-transparent text-white hover:bg-white/15 rounded-full px-2.5"
              >
                অ্যাডমিন লগইন
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* 3. Four Metric Stats Grid (Matching mockup exact layout) */}
        <section className="grid grid-cols-2 gap-2.5">
          {/* Card 1: মোট পণ্য */}
          <div className="bg-white rounded-2xl p-3 shadow-xs border border-emerald-950/5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-500">মোট পণ্য</p>
              <p className="text-xl font-bold text-slate-800 mt-0.5">
                {formatNumber(products.length)}
              </p>
            </div>
            <div className="size-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Package className="size-5" />
            </div>
          </div>

          {/* Card 2: আজকের বিক্রি */}
          <div className="bg-white rounded-2xl p-3 shadow-xs border border-emerald-950/5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-500">আজকের বিক্রি</p>
              <p className="text-xl font-bold text-slate-800 mt-0.5">
                {formatNumber(todaySalesCount)}
              </p>
            </div>
            <div className="size-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <ShoppingCart className="size-5" />
            </div>
          </div>

          {/* Card 3: কম স্টক */}
          <div className="bg-white rounded-2xl p-3 shadow-xs border border-emerald-950/5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-500">কম স্টক</p>
              <p className="text-xl font-bold text-rose-600 mt-0.5">
                {formatNumber(lowStockCount)}
              </p>
            </div>
            <div className="size-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="size-5" />
            </div>
          </div>

          {/* Card 4: মোট বিক্রি */}
          <div className="bg-white rounded-2xl p-3 shadow-xs border border-emerald-950/5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-500">মোট বিক্রি</p>
              <p className="text-base font-bold text-emerald-700 mt-0.5 truncate max-w-[90px]">
                {formatTaka(totalSalesRevenue)}
              </p>
            </div>
            <div className="size-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
              <TrendingUp className="size-5" />
            </div>
          </div>
        </section>

        {/* 4. দ্রুত অ্যাক্সেস (Quick Actions - 4 Tiles as in Mockup) */}
        <section className="space-y-2">
          <h3 className="text-xs font-bold text-slate-700 tracking-wide uppercase px-1">
            দ্রুত অ্যাক্সেস
          </h3>
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("products")}
              className="flex flex-col items-center justify-center gap-1.5 p-2.5 bg-white rounded-2xl border border-emerald-950/5 shadow-xs hover:border-emerald-300 transition text-center"
            >
              <div className="size-9 rounded-xl bg-[#0d4a2d] text-white flex items-center justify-center shadow-xs">
                <Package className="size-4" />
              </div>
              <span className="text-[11px] font-semibold text-slate-700">পণ্য দেখুন</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isAdmin) setProductDialogOpen(true);
                else setAdminLoginOpen(true);
              }}
              className="flex flex-col items-center justify-center gap-1.5 p-2.5 bg-white rounded-2xl border border-emerald-950/5 shadow-xs hover:border-emerald-300 transition text-center"
            >
              <div className="size-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                <Plus className="size-4" />
              </div>
              <span className="text-[11px] font-semibold text-slate-700">নতুন পণ্য</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isAdmin) navigate({ to: "/admin/orders" });
                else setOrderDialogOpen(true);
              }}
              className="flex flex-col items-center justify-center gap-1.5 p-2.5 bg-white rounded-2xl border border-emerald-950/5 shadow-xs hover:border-emerald-300 transition text-center"
            >
              <div className="size-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-xs">
                <BarChart3 className="size-4" />
              </div>
              <span className="text-[11px] font-semibold text-slate-700">বিক্রির রিপোর্ট</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isAdmin) navigate({ to: "/admin" });
                else setAdminLoginOpen(true);
              }}
              className="flex flex-col items-center justify-center gap-1.5 p-2.5 bg-white rounded-2xl border border-emerald-950/5 shadow-xs hover:border-emerald-300 transition text-center"
            >
              <div className="size-9 rounded-xl bg-slate-700 text-white flex items-center justify-center shadow-xs">
                <Settings className="size-4" />
              </div>
              <span className="text-[11px] font-semibold text-slate-700">সেটিংস</span>
            </button>
          </div>
        </section>

        {/* 5. Promotional Hero Banner (As in Mockup) */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0d4a2d] to-[#166534] p-4 text-white shadow-md">
          <div className="relative z-10 max-w-[65%] space-y-1.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold bg-[#d97706] text-white px-2 py-0.5 rounded-full">
              <Sparkles className="size-3" /> Brahmaputra Express
            </span>
            <h3 className="font-display text-lg font-bold leading-tight">
              আরও সুন্দর আপনার ঘর
            </h3>
            <p className="text-[11px] text-emerald-100/90 leading-snug">
              প্রিমিয়াম বেডশিট, শাড়ি ও আধুনিক লেডিস কালেকশন
            </p>
          </div>
          <div className="absolute -right-4 -bottom-4 size-32 opacity-30 text-8xl flex items-center justify-center pointer-events-none">
            🌺
          </div>
        </section>

        {/* 6. Product List Section Header & Search */}
        <section className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-slate-800 flex items-center gap-1.5">
              <span>পণ্য তালিকা</span>
              <span className="text-xs font-normal text-slate-500">
                ({formatNumber(filteredProducts.length)}টি)
              </span>
            </h3>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs font-medium text-emerald-800 border-emerald-300 bg-emerald-50/50 hover:bg-emerald-100"
              onClick={() => setOrderDialogOpen(true)}
            >
              <ShoppingBag className="size-3.5 mr-1 text-emerald-700" />
              অর্ডার নিন
            </Button>
          </div>

          {/* Search bar matching mockup */}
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
              className="h-11 rounded-2xl bg-white pl-10 pr-4 text-sm border-slate-200 shadow-xs focus-visible:ring-[#0d4a2d]"
            />
          </div>

          {/* Category Chips (সব, বেডশিট, কুইল্ট, নারী পোশাক ইত্যাদি) */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
            <button
              type="button"
              onClick={() =>
                navigate({
                  search: (prev) => ({ ...prev, cat: "all", page: 1 }),
                  replace: true,
                })
              }
              className={`rounded-full px-3.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                selectedCat === "all"
                  ? "bg-[#0d4a2d] text-white shadow-xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:border-slate-300"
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
                className={`rounded-full px-3.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedCat === c.slug
                    ? "bg-[#0d4a2d] text-white shadow-xs"
                    : "bg-white text-slate-600 border border-slate-200 hover:border-slate-300"
                }`}
              >
                {c.icon ? `${c.icon} ` : ""}{c.name}
              </button>
            ))}
          </div>

          {/* 7. Product Grid - 2 Columns exactly like mockup */}
          {loadingProducts ? (
            <div className="grid grid-cols-2 gap-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-60 rounded-2xl bg-slate-200 animate-pulse" />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-slate-500 bg-white rounded-2xl border border-dashed p-6">
              <PackageOpen className="size-12 text-slate-300 mb-2" />
              <p className="font-semibold text-slate-700">কোনো পণ্য পাওয়া যায়নি</p>
              <p className="text-xs text-slate-400 mt-1">অন্য ক্যাটাগরি বা নামে অনুসন্ধান করুন</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {filteredProducts.map((p: any) => {
                const stockCount = totalStock(p);
                const hasVariants = p.variants && p.variants.length > 0;
                const firstVar = hasVariants ? p.variants[0] : null;
                const displayPrice = firstVar ? firstVar.price : p.price;
                const sizeLabel = firstVar ? `(${firstVar.size_label})` : p.category?.name ? `(${p.category.name})` : "";

                return (
                  <Link
                    key={p.id}
                    to="/products/$id"
                    params={{ id: p.id }}
                    className="group bg-white rounded-2xl overflow-hidden border border-slate-100 shadow-xs hover:shadow-md transition flex flex-col justify-between"
                  >
                    {/* Image */}
                    <div className="relative aspect-square w-full bg-slate-100 overflow-hidden">
                      {p.image_url ? (
                        <img
                          src={
                            p.image_url.startsWith("http")
                              ? p.image_url
                              : `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/product-images/${p.image_url}`
                          }
                          alt={p.name}
                          className="size-full object-cover group-hover:scale-105 transition-transform duration-300"
                          loading="lazy"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = "none";
                          }}
                        />
                      ) : (
                        <div className="size-full flex items-center justify-center text-4xl">
                          🛍️
                        </div>
                      )}
                    </div>

                    {/* Details */}
                    <div className="p-2.5 flex-1 flex flex-col justify-between space-y-1.5">
                      <div>
                        <h4 className="font-bold text-xs text-slate-800 line-clamp-1 leading-tight group-hover:text-[#0d4a2d] transition">
                          {p.name}
                        </h4>
                        {sizeLabel && (
                          <p className="text-[10px] text-slate-400 line-clamp-1">
                            {sizeLabel}
                          </p>
                        )}
                      </div>

                      {/* Price and Stock Badge matching mockup */}
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-display font-bold text-sm text-[#0d4a2d]">
                          {formatTaka(Number(displayPrice || 0))}
                        </span>

                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                            stockCount <= 0
                              ? "bg-rose-100 text-rose-700"
                              : stockCount <= 5
                              ? "bg-amber-100 text-amber-700"
                              : "bg-[#0d4a2d] text-white"
                          }`}
                        >
                          স্টক: {formatNumber(stockCount)}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* 8. Bottom App Navigation Bar (Matching mockup exactly) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 max-w-md mx-auto bg-white border-t border-slate-200/80 px-4 py-2 flex items-center justify-between shadow-lg">
        <button
          type="button"
          onClick={() => {
            setActiveTab("home");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold transition ${
            activeTab === "home" ? "text-[#0d4a2d]" : "text-slate-400 hover:text-slate-600"
          }`}
        >
          <Home className="size-5" />
          <span>হোম</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("products");
            window.scrollTo({ top: 520, behavior: "smooth" });
          }}
          className="flex flex-col items-center gap-0.5 text-[10px] font-semibold text-slate-400 hover:text-slate-600 transition"
        >
          <Package className="size-5" />
          <span>পণ্য</span>
        </button>

        {/* Center Floating Action for Quick Order */}
        <button
          type="button"
          onClick={() => setOrderDialogOpen(true)}
          className="-mt-5 flex size-12 flex-col items-center justify-center rounded-full bg-[#0d4a2d] text-white shadow-lg border-4 border-[#f6f9f7] hover:scale-105 active:scale-95 transition"
        >
          <ShoppingCart className="size-5" />
        </button>

        <button
          type="button"
          onClick={() => {
            if (isAdmin) navigate({ to: "/admin/orders" });
            else setOrderDialogOpen(true);
          }}
          className="flex flex-col items-center gap-0.5 text-[10px] font-semibold text-slate-400 hover:text-slate-600 transition"
        >
          <BarChart3 className="size-5" />
          <span>বিক্রি</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (isAdmin) navigate({ to: "/admin" });
            else setAdminLoginOpen(true);
          }}
          className="flex flex-col items-center gap-0.5 text-[10px] font-semibold text-slate-400 hover:text-slate-600 transition"
        >
          <User className="size-5" />
          <span>{isAdmin ? "অ্যাডমিন" : "লগইন"}</span>
        </button>
      </nav>

      {/* Dialogs */}
      <OrderEntryDialog open={orderDialogOpen} onOpenChange={setOrderDialogOpen} />
      <ProductDialog open={productDialogOpen} onOpenChange={setProductDialogOpen} product={null} onSaved={refetch} />
      <AdminLoginDialog open={adminLoginOpen} onOpenChange={setAdminLoginOpen} />
    </div>
  );
}
export default BrahmaputraHome;
