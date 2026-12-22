import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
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
  Heart,
  Users,
  UserCheck,
  UserX,
  Layers,
  Warehouse,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { BrandLogo } from "@/components/BrandLogo";
import { BusinessOverviewCard } from "@/components/BusinessOverviewCard";
import { LowStockAlertDialog } from "@/components/LowStockAlertDialog";
import { ProductDialog } from "@/components/products/ProductDialog";
import { OrderEntryDialog } from "@/components/orders/OrderEntryDialog";
import { AdminLoginDialog } from "@/components/auth/AdminLoginDialog";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchProductsWithDetails,
  formatNumber,
  formatTaka,
  productsQueryKey,
} from "@/lib/products";
import { totalStock, needsRestock, variantsOf } from "@/lib/catalog";
import { useAuthSession, logout } from "@/lib/auth-session";
import { useFavorites } from "@/lib/favorites";
import { useUserProfile } from "@/lib/profile";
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
      { title: "Brahmaputra Lifestyle — স্মার্ট ইনভেন্টরি ও পণ্য" },
      {
        name: "description",
        content:
          "Brahmaputra Lifestyle — Style for Life, Comfort for Home. স্মার্ট ইনভেন্টরি ম্যানেজমেন্ট।",
      },
    ],
  }),
  component: BrahmaputraHome,
});

const MY_ORDERS_PAGE_SIZE = 15;
const PRODUCT_GRID_BATCH = 24;

export function BrahmaputraHome() {
  const qc = useQueryClient();
  const { session, isAdmin, userName } = useAuthSession();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/" });

  const [activeTab, setActiveTab] = useState<"home" | "products" | "my-orders">("home");
  const [myOrdersPage, setMyOrdersPage] = useState(1);
  const [myOrdersSearch, setMyOrdersSearch] = useState("");
  const [debouncedMyOrdersSearch, setDebouncedMyOrdersSearch] = useState("");
  const [searchInput, setSearchInput] = useState(search.q);
  const [visibleProductsCount, setVisibleProductsCount] = useState(PRODUCT_GRID_BATCH);
  const [productDialogOpen, setProductDialogOpen] = useState(false);
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [adminLoginOpen, setAdminLoginOpen] = useState(false);
  const [lowStockOpen, setLowStockOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const { favoriteIds, favoriteCount, isFavorite, toggleFavorite } = useFavorites();
  const { profile } = useUserProfile();

  // Keep local search input synced when URL changes externally
  useEffect(() => {
    setSearchInput(search.q);
  }, [search.q]);

  // Debounce product search URL updates to avoid re-rendering full tree on every keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== search.q) {
        navigate({
          search: (prev) => ({ ...prev, q: searchInput, page: 1 }),
          replace: true,
        });
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchInput, search.q, navigate]);

  // Debounce "My Orders" DB search queries
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedMyOrdersSearch(myOrdersSearch.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [myOrdersSearch]);

  const handleToggleFavorite = useCallback(
    (productId: string) => {
      toggleFavorite(productId);
    },
    [toggleFavorite],
  );

  // Queries
  const { data: products = [], isLoading: loadingProducts, refetch } = useQuery({
    queryKey: productsQueryKey,
    queryFn: fetchProductsWithDetails,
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
      let q = (supabase as any)
        .from("orders")
        .select("id, total_amount, status, notes, created_at, items:order_items(quantity)");
      if (!isAdmin && session?.employeeDbId) {
        q = q.eq("employee_id", session.employeeDbId);
      }
      const { data, error } = await q;
      if (error) return [];
      return data ?? [];
    },
  });

  const { data: myOrdersResult, isLoading: loadingMyOrders } = useQuery({
    queryKey: [...ordersQueryKey, "my-orders", session?.employeeDbId, myOrdersPage, debouncedMyOrdersSearch],
    enabled: activeTab === "my-orders" && Boolean(session?.employeeDbId || isAdmin),
    queryFn: async () => {
      const from = (myOrdersPage - 1) * MY_ORDERS_PAGE_SIZE;
      const to = from + MY_ORDERS_PAGE_SIZE - 1;
      const qText = debouncedMyOrdersSearch;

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

  const employeeStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "approved" | "rejected" }) => {
      const { error } = await (supabase as any)
        .from("employees")
        .update({ status })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, { status }) => {
      toast.success(status === "approved" ? "এমপ্লয়ী অ্যাপ্রুভ হয়েছে!" : "রিকোয়েস্ট রিজেক্ট হয়েছে");
      qc.invalidateQueries({ queryKey: employeesQueryKey });
    },
    onError: () => toast.error("আপডেট করা যায়নি"),
  });

  // Calculations
  const lowStockProducts = useMemo(
    () => products.filter(needsRestock),
    [products],
  );
  const lowStockCount = lowStockProducts.length;
  const totalAlertCount = lowStockCount + (isAdmin ? pendingEmployees.length : 0);

  const employeeTodayOrdersCount = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    const todayLocal = `${y}-${m}-${d}`;
    return orders.filter((o: any) => {
      if (!o.created_at || o.status === "cancelled") return false;
      const dt = new Date(o.created_at);
      const oy = dt.getFullYear();
      const om = String(dt.getMonth() + 1).padStart(2, "0");
      const od = String(dt.getDate()).padStart(2, "0");
      return `${oy}-${om}-${od}` === todayLocal;
    }).length;
  }, [orders]);

  const totalStockPieces = useMemo(
    () => products.reduce((sum: number, p: any) => sum + totalStock(p), 0),
    [products],
  );

  // Pick a featured product image for the home hero banner if available
  const heroImageSrc = useMemo(() => {
    const withImage = products.find((p: any) => p.imageSrc || p.thumbSrc);
    return withImage ? (withImage.imageSrc ?? withImage.thumbSrc) : null;
  }, [products]);

  // Filter products by search & category
  const query = search.q.trim().toLowerCase();
  const selectedCat = search.cat;
  const [selectedVariant, setSelectedVariant] = useState<string>("all");

  useEffect(() => {
    setSelectedVariant("all");
  }, [selectedCat]);

  useEffect(() => {
    setVisibleProductsCount(PRODUCT_GRID_BATCH);
  }, [query, selectedCat, selectedVariant, favoritesOnly]);

  const filteredProducts = useMemo(() => {
    return products.filter((p: any) => {
      if (favoritesOnly && !favoriteIds.includes(p.id)) return false;
      const matchesSearch = !query || p.name.toLowerCase().includes(query);
      const matchesCat =
        selectedCat === "all" ||
        p.category_id === selectedCat ||
        p.category?.slug === selectedCat ||
        (selectedCat === "bedsheet" && p.name.includes("বেডশিট"));
      return matchesSearch && matchesCat;
    });
  }, [products, query, selectedCat, favoritesOnly, favoriteIds]);

  // Dynamic variant stock breakdown for currently filtered category/products
  const filteredVariantSummary = useMemo(() => {
    const totals = new Map<string, number>();
    for (const p of filteredProducts as any[]) {
      for (const v of variantsOf(p)) {
        const label = (v.label || "স্ট্যান্ডার্ড").trim();
        totals.set(label, (totals.get(label) ?? 0) + Number(v.stock || 0));
      }
    }
    return Array.from(totals.entries()).map(([label, stock]) => ({ label, stock }));
  }, [filteredProducts]);

  const activeVariantStock = useMemo(() => {
    if (selectedVariant === "all") {
      return filteredVariantSummary.reduce((sum, item) => sum + item.stock, 0);
    }
    return filteredVariantSummary.find((item) => item.label === selectedVariant)?.stock ?? 0;
  }, [filteredVariantSummary, selectedVariant]);

  const displayedProducts = useMemo(() => {
    if (selectedVariant === "all") return filteredProducts;
    return filteredProducts.filter((p: any) =>
      variantsOf(p).some((v) => (v.label || "স্ট্যান্ডার্ড").trim() === selectedVariant),
    );
  }, [filteredProducts, selectedVariant]);

  const visibleProducts = useMemo(
    () => displayedProducts.slice(0, visibleProductsCount),
    [displayedProducts, visibleProductsCount],
  );

  const openProductsTab = () => {
    setActiveTab("products");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="mx-auto min-h-screen max-w-md bg-[#F7F5EE] text-slate-800 pb-24 shadow-2xl relative font-sans overflow-x-hidden">
      {/* 1. Top App Bar - Deep Forest Green matching mockup */}
      <header
        className="sticky top-0 z-30 bg-[#0B462B] px-4 py-3 text-white shadow-md"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
      >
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
          ) : (
            <button
              type="button"
              className="rounded-full p-1.5 hover:bg-white/10 transition"
              onClick={() => setSidebarOpen(true)}
              title="মেনু"
              aria-label="মেনু"
            >
              <Menu className="size-6 text-emerald-100" />
            </button>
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
          {/* Welcome Profile Greeting Row (clickable to open /profile page) */}
          <section className="flex items-center justify-between gap-2 px-1 pt-0.5">
            <button
              type="button"
              onClick={() => navigate({ to: "/profile" })}
              className="flex items-center gap-3 min-w-0 text-left group rounded-xl p-1 -m-1 hover:bg-white/70 transition"
              title="প্রোফাইল দেখুন"
            >
              <div className="size-12 shrink-0 rounded-full bg-[#E6ECE6] border-2 border-[#0B462B]/20 flex items-center justify-center overflow-hidden shadow-xs group-hover:border-[#0B462B]/50 transition">
                {profile.avatarDataUrl ? (
                  <img
                    src={profile.avatarDataUrl}
                    alt={profile.displayName}
                    className="size-full object-cover"
                  />
                ) : (
                  <span className="text-2xl" aria-hidden="true">
                    🌿
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 leading-tight">স্বাগতম,</p>
                <h2 className="text-lg font-bold text-slate-900 leading-tight truncate group-hover:text-[#0B462B] transition">
                  {profile.displayName || userName || (isAdmin ? "Admin" : "ব্যবহারকারী")}
                </h2>
                <p className="text-[11px] text-slate-500 truncate">
                  {isAdmin ? "ব্যবসার সার্বিক হিসাব" : "আজকের কাজ ও স্টক"}
                </p>
              </div>
            </button>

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

          {/* Pending Employee Request Alert Card for Admin (with inline Approve/Reject) */}
          {isAdmin && pendingEmployees.length > 0 && (
            <section className="rounded-2xl border border-amber-300/80 bg-amber-50 p-3.5 space-y-2.5 shadow-2xs">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white font-bold text-[11px]">
                    {formatNumber(pendingEmployees.length)}
                  </span>
                  <span className="font-bold text-amber-950 truncate">
                    নতুন এমপ্লয়ী জয়েন রিকোয়েস্ট
                  </span>
                </div>
                <Link
                  to="/admin/employees"
                  className="shrink-0 font-bold text-[#0B462B] hover:underline"
                >
                  সব দেখুন →
                </Link>
              </div>

              <div className="space-y-1.5">
                {pendingEmployees.map((emp: any) => (
                  <div
                    key={emp.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-white px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{emp.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        কোড: <span className="font-semibold text-slate-700">{emp.employee_id}</span>
                        {emp.phone ? ` · ${emp.phone}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={employeeStatusMutation.isPending}
                        onClick={() =>
                          employeeStatusMutation.mutate({ id: emp.id, status: "approved" })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50 transition"
                      >
                        <UserCheck className="size-3.5" />
                        <span>অ্যাপ্রুভ</span>
                      </button>
                      <button
                        type="button"
                        disabled={employeeStatusMutation.isPending}
                        onClick={() =>
                          employeeStatusMutation.mutate({ id: emp.id, status: "rejected" })
                        }
                        className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50 transition"
                        title="রিজেক্ট করুন"
                        aria-label="রিজেক্ট করুন"
                      >
                        <UserX className="size-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Admin: Full Business Overview with View More | Employee: Only essential work/stock info */}
          {isAdmin ? (
            <BusinessOverviewCard
              products={products}
              orders={orders}
              onOpenProducts={openProductsTab}
              onOpenOrders={() => navigate({ to: "/admin/orders" })}
              onOpenLowStock={() => setLowStockOpen(true)}
              defaultPreset="today"
              collapsible
            />
          ) : (
            <section className="rounded-2xl border border-[#EAE6DA] bg-white p-3 shadow-card">
              <div className="grid grid-cols-3 gap-2 text-center">
                <button
                  type="button"
                  onClick={() => setActiveTab("my-orders")}
                  className="rounded-xl bg-[#EAF4EE]/60 px-2 py-2.5 hover:bg-[#EAF4EE] transition"
                >
                  <p className="text-[10px] font-semibold text-slate-500">আজকের অর্ডার</p>
                  <p className="mt-0.5 text-base font-bold text-[#0B462B] tabular-nums">
                    {formatNumber(employeeTodayOrdersCount)}টি
                  </p>
                </button>

                <button
                  type="button"
                  onClick={openProductsTab}
                  className="rounded-xl bg-[#FDF4E3]/70 px-2 py-2.5 hover:bg-[#FDF4E3] transition"
                >
                  <p className="text-[10px] font-semibold text-slate-500">মোট স্টক</p>
                  <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                    {formatNumber(totalStockPieces)} পিস
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setLowStockOpen(true)}
                  className="rounded-xl bg-[#FEECEB]/70 px-2 py-2.5 hover:bg-[#FEECEB] transition"
                >
                  <p className="text-[10px] font-semibold text-slate-500">কম স্টক</p>
                  <p className="mt-0.5 text-base font-bold text-[#DC2626] tabular-nums">
                    {formatNumber(lowStockCount)}টি
                  </p>
                </button>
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
                    onClick={() => navigate({ to: "/admin/settings" })}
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

          {/* Promotional Hero Banner matching mockup ("আরও সুন্দর আপনার ঘর" + "Brahmaputra Lifestyle") */}
          <section
            onClick={openProductsTab}
            className="relative h-36 cursor-pointer overflow-hidden rounded-2xl bg-gradient-to-r from-[#173E2B] via-[#0B462B] to-[#1D6342] text-white shadow-md border border-[#0B462B]/20"
          >
            {heroImageSrc && (
              <img
                src={heroImageSrc}
                alt="Brahmaputra Lifestyle কালেকশন"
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
                Brahmaputra Lifestyle
              </span>
            </div>
          </section>

          {/* Quick Preview of Latest Products + Order CTA */}
          <section className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-sm font-bold text-slate-800">সাম্প্রতিক পণ্য</h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setFavoritesOnly(true);
                    openProductsTab();
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 transition"
                >
                  <Heart className="size-3 fill-rose-500 text-rose-500" />
                  <span>প্রিয় ({formatNumber(favoriteCount)})</span>
                </button>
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
                  onClick={() => {
                    setFavoritesOnly(false);
                    openProductsTab();
                  }}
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
                  <ProductGridCard
                    key={p.id}
                    product={p}
                    liked={isFavorite(p.id)}
                    onToggleFavorite={handleToggleFavorite}
                  />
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
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="পণ্য খুঁজুন..."
              className="h-11 rounded-xl bg-white pl-10 pr-4 text-sm border-[#E5E1D5] shadow-2xs focus-visible:ring-[#0B462B]"
            />
          </div>

          {/* Category Filter Pills (সব, প্রিয়, বেডশিট, কুইল্ট...) */}
          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            <button
              type="button"
              onClick={() => setFavoritesOnly((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                favoritesOnly
                  ? "bg-rose-600 text-white shadow-xs"
                  : "bg-white text-rose-600 border border-rose-200 hover:bg-rose-50"
              }`}
            >
              <Heart className={`size-3.5 ${favoritesOnly ? "fill-white text-white" : "fill-rose-500 text-rose-500"}`} />
              <span>প্রিয় ({formatNumber(favoriteCount)})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFavoritesOnly(false);
                navigate({
                  search: (prev) => ({ ...prev, cat: "all", page: 1 }),
                  replace: true,
                });
              }}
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

          {/* Variant Dropdown Filter + Selected Variant Stock Count */}
          {filteredVariantSummary.length > 0 && (
            <div className="bg-white rounded-xl px-3 py-2 border border-[#EAE6DA] shadow-2xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="text-xs font-semibold text-slate-500 shrink-0">
                  ভ্যারিয়েন্ট:
                </span>
                <select
                  value={selectedVariant}
                  onChange={(e) => setSelectedVariant(e.target.value)}
                  aria-label="ভ্যারিয়েন্ট বাছাই করুন"
                  className="h-8 flex-1 min-w-0 rounded-lg border border-[#E5E1D5] bg-[#F7F5EE]/70 px-2.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0B462B]/30"
                >
                  <option value="all">সব (All)</option>
                  {filteredVariantSummary.map((item) => (
                    <option key={item.label} value={item.label}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="shrink-0 rounded-lg bg-[#EAF4EE] px-2.5 py-1 text-xs font-bold text-[#0B462B] tabular-nums">
                {formatNumber(activeVariantStock)} পিস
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
          ) : displayedProducts.length === 0 ? (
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
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                {visibleProducts.map((p: any) => (
                  <ProductGridCard
                    key={p.id}
                    product={p}
                    liked={isFavorite(p.id)}
                    onToggleFavorite={handleToggleFavorite}
                  />
                ))}
              </div>
              {displayedProducts.length > visibleProductsCount && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setVisibleProductsCount((c) => c + PRODUCT_GRID_BATCH)}
                  className="w-full h-10 rounded-xl border-[#E5E1D5] bg-white text-xs font-bold text-[#0B462B] hover:bg-emerald-50"
                >
                  আরও পণ্য দেখুন ({formatNumber(displayedProducts.length - visibleProductsCount)}টি বাকি)
                </Button>
              )}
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
        style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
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
              onClick={() => navigate({ to: "/profile" })}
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

      {/* Sidebar Drawer (3-bar Menu) */}
      <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent side="left" className="w-72 p-0 bg-[#F7F5EE] border-r border-[#E7E3D8] flex flex-col">
          <SheetHeader className="bg-[#0B462B] px-4 py-4 text-white text-left">
            <SheetTitle className="text-white">
              <BrandLogo size="sm" />
            </SheetTitle>
            <div className="mt-2 pt-2 border-t border-white/15 flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">
                  {profile.displayName || userName || (isAdmin ? "Admin" : "ব্যবহারকারী")}
                </p>
                <p className="text-[11px] text-emerald-200">
                  {isAdmin ? "অ্যাডমিন" : `এমপ্লয়ী${session?.employeeCode ? ` (${session.employeeCode})` : ""}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSidebarOpen(false);
                  navigate({ to: "/profile" });
                }}
                className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25 transition"
              >
                প্রোফাইল
              </button>
            </div>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto p-3 space-y-1 text-sm">
            <button
              type="button"
              onClick={() => {
                setActiveTab("home");
                setSidebarOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 font-semibold text-slate-700 hover:bg-white transition"
            >
              <Home className="size-4 text-[#0B462B]" />
              <span>হোম</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setFavoritesOnly(false);
                setSidebarOpen(false);
                openProductsTab();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 font-semibold text-slate-700 hover:bg-white transition"
            >
              <Package className="size-4 text-[#0B462B]" />
              <span>সব পণ্য ({formatNumber(products.length)})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setFavoritesOnly(true);
                setSidebarOpen(false);
                openProductsTab();
              }}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 font-semibold text-slate-700 hover:bg-white transition"
            >
              <span className="flex items-center gap-2.5">
                <Heart className="size-4 fill-rose-500 text-rose-500" />
                <span>প্রিয় পণ্য</span>
              </span>
              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-600 tabular-nums">
                {formatNumber(favoriteCount)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                setOrderDialogOpen(true);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 font-semibold text-slate-700 hover:bg-white transition"
            >
              <ShoppingBag className="size-4 text-[#0B462B]" />
              <span>নতুন অর্ডার নিন</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                setActiveTab("my-orders");
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 font-semibold text-slate-700 hover:bg-white transition"
            >
              <FileText className="size-4 text-[#0B462B]" />
              <span>আমার অর্ডার</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                setLowStockOpen(true);
              }}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 font-semibold text-slate-700 hover:bg-white transition"
            >
              <span className="flex items-center gap-2.5">
                <AlertTriangle className="size-4 text-rose-600" />
                <span>কম স্টক সতর্কতা</span>
              </span>
              {lowStockCount > 0 && (
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-600 tabular-nums">
                  {formatNumber(lowStockCount)}
                </span>
              )}
            </button>

            {isAdmin && (
              <div className="pt-2 mt-2 border-t border-[#E7E3D8] space-y-1">
                <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  অ্যাডমিন প্যানেল
                </p>
                <Link
                  to="/admin"
                  onClick={() => setSidebarOpen(false)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 font-semibold text-slate-700 hover:bg-white transition"
                >
                  <TrendingUp className="size-4 text-[#0B462B]" />
                  <span>ড্যাশবোর্ড</span>
                </Link>
                <Link
                  to="/admin/products"
                  onClick={() => setSidebarOpen(false)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 font-semibold text-slate-700 hover:bg-white transition"
                >
                  <Package className="size-4 text-[#0B462B]" />
                  <span>পণ্য ম্যানেজমেন্ট</span>
                </Link>
                <Link
                  to="/admin/categories"
                  onClick={() => setSidebarOpen(false)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 font-semibold text-slate-700 hover:bg-white transition"
                >
                  <Layers className="size-4 text-[#0B462B]" />
                  <span>ক্যাটাগরি</span>
                </Link>
                <Link
                  to="/admin/orders"
                  onClick={() => setSidebarOpen(false)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 font-semibold text-slate-700 hover:bg-white transition"
                >
                  <ShoppingCart className="size-4 text-[#0B462B]" />
                  <span>অর্ডারসমূহ</span>
                </Link>
                <Link
                  to="/admin/employees"
                  onClick={() => setSidebarOpen(false)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 font-semibold text-slate-700 hover:bg-white transition"
                >
                  <Users className="size-4 text-[#0B462B]" />
                  <span>এমপ্লয়ী</span>
                </Link>
                <Link
                  to="/admin/inventory"
                  onClick={() => setSidebarOpen(false)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 font-semibold text-slate-700 hover:bg-white transition"
                >
                  <Warehouse className="size-4 text-[#0B462B]" />
                  <span>ইনভেন্টরি</span>
                </Link>
                <Link
                  to="/admin/settings"
                  onClick={() => setSidebarOpen(false)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 font-semibold text-slate-700 hover:bg-white transition"
                >
                  <Settings className="size-4 text-[#0B462B]" />
                  <span>সেটিংস</span>
                </Link>
              </div>
            )}
          </div>

          <div className="p-3 border-t border-[#E7E3D8]">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSidebarOpen(false);
                logout();
              }}
              className="w-full rounded-xl border-rose-200 bg-white text-rose-600 hover:bg-rose-50 hover:text-rose-700 gap-2"
            >
              <LogOut className="size-4" />
              <span>লগআউট</span>
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

const ProductGridCard = memo(function ProductGridCard({
  product: p,
  liked,
  onToggleFavorite,
}: {
  product: any;
  liked?: boolean;
  onToggleFavorite?: (productId: string) => void;
}) {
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
        {onToggleFavorite && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleFavorite(p.id);
            }}
            aria-label={liked ? "প্রিয় থেকে সরান" : "প্রিয় তালিকায় রাখুন"}
            className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-full bg-white/90 shadow-sm hover:scale-110 transition"
          >
            <Heart
              className={`size-4 ${liked ? "fill-rose-500 text-rose-500" : "text-slate-500"}`}
            />
          </button>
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
});

export default BrahmaputraHome;
