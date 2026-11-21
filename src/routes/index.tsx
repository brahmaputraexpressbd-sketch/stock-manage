import { useMemo, useRef, useState, type ReactNode } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Loader2,
  PackageOpen,
  Plus,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ProductCard } from "@/components/products/ProductCard";
import { ProductDialog } from "@/components/products/ProductDialog";
import { OrderEntryDialog } from "@/components/orders/OrderEntryDialog";
import { ShoppingBag } from "lucide-react";
import { usePwaInstall } from "@/hooks/use-pwa-install";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchProducts,
  fetchStorageUsage,
  formatNumber,
  formatTaka,
  productQueryKey,
  productsQueryKey,
  removeProductImage,
  storageQueryKey,
  type Product,
} from "@/lib/products";
import {
  filterProducts,
  needsRestock,
  pageList,
  paginate,
  stockValue,
  summarizeCatalog,
  totalStock,
  uniquePrices,
  PAGE_SIZE,
  type StockFilter,
  type Variant,
} from "@/lib/catalog";
import { cn } from "@/lib/utils";
import { useAuthSession } from "@/lib/auth-session";
import { recordActivity } from "@/lib/activity-log";
import { UserBar } from "@/components/auth/UserBar";
import { useDebouncedStock } from "@/hooks/use-debounced-stock";

const searchSchema = z.object({
  q: fallback(z.string(), "").default(""),
  stock: fallback(z.string(), "all").default("all"),
  price: fallback(z.number(), 0).default(0),
  page: fallback(z.number(), 1).default(1),
});

export const Route = createFileRoute("/")({
  validateSearch: zodValidator(searchSchema),
  head: () => ({
    meta: [
      { title: "ব্রহ্মপুত্র Express — পণ্য ও স্টক" },
      {
        name: "description",
        content: "ব্রহ্মপুত্র Express — সব পণ্যের নাম, দাম, স্টক এক জায়গায়। Style for Life, Comfort for Home.",
      },
      { property: "og:title", content: "ব্রহ্মপুত্র Express — পণ্য ও স্টক" },
      {
        property: "og:description",
        content: "ব্রহ্মপুত্র Express — সব পণ্যের নাম, দাম, স্টক এক জায়গায়।",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const filters: { id: StockFilter; label: string }[] = [
  { id: "all", label: "সব" },
  { id: "low", label: "কম স্টক" },
  { id: "out", label: "স্টক শেষ" },
];

function Index() {
  const { isAdmin, userName } = useAuthSession();
  const { stepStock } = useDebouncedStock();
  const qc = useQueryClient();
  const {
    data: products = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: productsQueryKey,
    queryFn: fetchProducts,
  });

  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const listTop = useRef<HTMLDivElement>(null);
  const query = search.q.slice(0, 100);
  const filter: StockFilter = filters.some((f) => f.id === search.stock)
    ? (search.stock as StockFilter)
    : "all";
  const priceFilter = search.price > 0 ? search.price : null;
  type Patch = {
    q?: string;
    stock?: string;
    price?: number;
    page?: number;
  };
  // Any filter change goes back to page 1.
  const setSearch = (patch: Patch) =>
    navigate({
      search: (prev) => ({ ...prev, page: 1, ...patch }),
      replace: true,
      resetScroll: false,
    });
  const [editing, setEditing] = useState<Product | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showInsights, setShowInsights] = useState(false);
  const pwa = usePwaInstall();

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: productsQueryKey });
    qc.invalidateQueries({ queryKey: storageQueryKey });
  };

  const deleteMutation = useMutation({
    mutationFn: async (p: Product) => {
      const { error } = await supabase.from("products").delete().eq("id", p.id);
      if (error) throw error;
      await removeProductImage(p.image_url);
      await recordActivity(`${userName} deleted product: ${p.name}`);
    },
    onSuccess: () => {
      toast.success("মুছে ফেলা হয়েছে");
      invalidate();
    },
    onError: () => toast.error("মোছা যায়নি"),
    onSettled: () => setDeleting(null),
  });

  const { data: storage, isError: storageError } = useQuery({
    queryKey: storageQueryKey,
    staleTime: 10 * 60 * 1000,
    queryFn: fetchStorageUsage,
  });

  const stats = useMemo(() => {
    const summary = summarizeCatalog(products);
    const low = products.filter(needsRestock).length;
    const topStock = products.reduce(
      (best, p) => (totalStock(p) > (best ? totalStock(best) : -1) ? p : best),
      null as (typeof products)[0] | null,
    );
    return {
      ...summary,
      low,
      topStock: topStock && totalStock(topStock) > 0 ? topStock : null,
    };
  }, [products]);

  const storageEstimate = useMemo(() => {
    if (!storage) return null;
    // Estimate capacity using actual average size (full image + thumb) per uploaded product.
    const avgMBPerProduct = storage.photoCount > 0 ? storage.usedMB / storage.photoCount : 1;
    const estimatedMore =
      avgMBPerProduct > 0 ? Math.floor(storage.remainingMB / avgMBPerProduct) : 0;
    return { ...storage, estimatedMore };
  }, [storage]);

  const prices = useMemo(() => uniquePrices(products), [products]);

  const isFiltered = query.trim() !== "" || filter !== "all" || priceFilter !== null;
  const filtered = useMemo(
    () => filterProducts(products, { q: query, stock: filter, price: priceFilter }),
    [products, query, filter, priceFilter],
  );
  const filteredSummary = useMemo(
    () => ({
      count: filtered.length,
      stock: filtered.reduce((s, p) => s + totalStock(p), 0),
      value: filtered.reduce((s, p) => s + stockValue(p), 0),
    }),
    [filtered],
  );
  const { items: visible, page, pageCount } = paginate(filtered, search.page);

  const goToPage = (n: number) => {
    navigate({ search: (prev) => ({ ...prev, page: n }), resetScroll: false });
    listTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  return (
    <div className="mx-auto min-h-screen max-w-2xl pb-28">
      <header className="bg-hero px-5 pb-16 pt-6 text-primary-foreground sm:rounded-b-3xl space-y-3">
        <UserBar />
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm opacity-80">পণ্য তালিকা</p>
          {pwa.canInstall && pwa.dismissed && (
            <button
              type="button"
              onClick={pwa.install}
              disabled={pwa.installing}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary-foreground/15 px-3 py-1 text-xs font-medium text-primary-foreground backdrop-blur transition-colors hover:bg-primary-foreground/25"
            >
              <Download className="size-3.5" />
              অ্যাপ ইনস্টল
            </button>
          )}
        </div>
        <h1 className="font-display text-4xl tracking-tight">ব্রহ্মপুত্র Express</h1>
        <p className="mt-1 text-sm opacity-80">Style for Life, Comfort for Home.</p>
      </header>

      <section className="-mt-11 grid grid-cols-3 gap-2 px-4">
        <Stat label="পণ্য" value={formatNumber(stats.count)} loading={isLoading} />
        <Stat label="মোট স্টক" value={formatNumber(stats.totalStock)} loading={isLoading} />
        <Stat label="কম/শেষ" value={formatNumber(stats.low)} highlight={stats.low > 0} loading={isLoading} />
      </section>
      <div className="mt-2.5 space-y-2 px-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 text-sm text-muted-foreground">
          {isLoading ? (
            <Skeleton className="h-4 w-36 rounded" />
          ) : (
            <p>
              স্টকের মোট দাম:{" "}
              <span className="font-semibold text-foreground">{formatTaka(stats.totalValue)}</span>
            </p>
          )}
          {stats.count > 0 && !isLoading && (
            <p>
              গড় দাম:{" "}
              <span className="font-semibold text-foreground">{formatTaka(stats.avgPrice)}</span>
            </p>
          )}
        </div>

        {(!storageError || stats.count > 0) && (
          <div className="rounded-2xl border bg-card p-3 shadow-card">
            {!storageError && (
              <>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <Database className="size-3.5 text-primary" />
                    ছবির স্টোরেজ
                  </span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {storageEstimate
                      ? `${formatNumber(storageEstimate.usedMB)} / ${formatNumber(storageEstimate.limitMB)} MB (${formatNumber(storageEstimate.usedPercent)}%)`
                      : "হিসাব হচ্ছে…"}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      (storageEstimate?.usedPercent ?? 0) > 85 ? "bg-destructive" : "bg-primary",
                    )}
                    style={{
                      width: `${Math.min(100, Math.max(storageEstimate?.usedPercent ?? 0, storageEstimate && storageEstimate.usedMB > 0 ? 2 : 0))}%`,
                    }}
                  />
                </div>
              </>
            )}
            <div
              className={cn(
                "flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground",
                !storageError && "mt-1.5",
              )}
            >
              <span>
                {!storageError
                  ? storageEstimate
                    ? `বাকি ${formatNumber(storageEstimate.remainingMB)} MB — আরও প্রায় ${formatNumber(storageEstimate.estimatedMore)}টি ছবিসহ বেডশিট রাখা যাবে`
                    : "স্টোরেজ তথ্য লোড হচ্ছে…"
                  : "স্টক ও দামের বিস্তারিত হিসাব"}
              </span>
              {stats.count > 0 && (
                <button
                  type="button"
                  onClick={() => setShowInsights((v) => !v)}
                  className="font-medium text-primary hover:underline"
                >
                  {showInsights ? "কম দেখুন" : "আরও হিসাব"}
                </button>
              )}
            </div>

            {showInsights && stats.count > 0 && (
              <div className="mt-2.5 space-y-2 border-t pt-2.5 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl bg-success/50 p-2 text-center">
                    <p className="text-muted-foreground">পর্যাপ্ত (&gt;5)</p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-success-foreground">
                      {formatNumber(stats.okCount)}টি
                    </p>
                  </div>
                  <div className="rounded-xl bg-warning/40 p-2 text-center">
                    <p className="text-muted-foreground">কম (1–5)</p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-warning-foreground">
                      {formatNumber(stats.lowCount)}টি
                    </p>
                  </div>
                  <div className="rounded-xl bg-destructive/10 p-2 text-center">
                    <p className="text-muted-foreground">শেষ (0)</p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-destructive">
                      {formatNumber(stats.outCount)}টি
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-muted/60 p-2">
                    <p className="text-muted-foreground">কোল সহ স্টক</p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                      {formatNumber(stats.kolStock)} পিস
                    </p>
                    <p className="text-[11px] tabular-nums text-muted-foreground">
                      মূল্য: {formatTaka(stats.kolValue)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-muted/60 p-2">
                    <p className="text-muted-foreground">কোল ছাড়া স্টক</p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                      {formatNumber(stats.noKolStock)} পিস
                    </p>
                    <p className="text-[11px] tabular-nums text-muted-foreground">
                      মূল্য: {formatTaka(stats.noKolValue)}
                    </p>
                  </div>
                  {stats.minPrice !== null && stats.maxPrice !== null && (
                    <div className="rounded-xl bg-muted/60 p-2">
                      <p className="text-muted-foreground">দাম রেঞ্জ</p>
                      <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                        {formatTaka(stats.minPrice)} – {formatTaka(stats.maxPrice)}
                      </p>
                    </div>
                  )}
                  {stats.topStock && (
                    <div className="rounded-xl bg-muted/60 p-2">
                      <p className="text-muted-foreground">সবচেয়ে বেশি স্টক</p>
                      <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
                        {stats.topStock.name} ({formatNumber(totalStock(stats.topStock))} পিস)
                      </p>
                    </div>
                  )}
                </div>

                {stats.priceBreakdown.length > 0 && (
                  <div className="rounded-xl bg-muted/60 p-2">
                    <p className="mb-1.5 font-medium text-muted-foreground">
                      দাম অনুযায়ী স্টক (ট্যাপ করলে ফিল্টার হবে)
                    </p>
                    <div className="space-y-1">
                      {stats.priceBreakdown.map((row) => (
                        <button
                          key={row.price}
                          type="button"
                          onClick={() =>
                            setSearch({ price: priceFilter === row.price ? 0 : row.price })
                          }
                          className={cn(
                            "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left transition-colors hover:bg-background",
                            priceFilter === row.price && "bg-background ring-1 ring-primary/40",
                          )}
                        >
                          <span className="font-semibold tabular-nums text-foreground">
                            {formatTaka(row.price)}
                          </span>
                          <span className="tabular-nums text-muted-foreground">
                            {formatNumber(row.designCount)}টি · {formatNumber(row.stock)} পিস
                          </span>
                          <span className="font-medium tabular-nums text-foreground">
                            {formatTaka(row.value)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div ref={listTop} className="scroll-mt-0" />
      <div className="sticky top-0 z-10 mt-3 space-y-2 bg-background/90 px-4 py-3 backdrop-blur">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search.q}
            onChange={(e) => setSearch({ q: e.target.value })}
            placeholder="পণ্য খুঁজুন…"
            className="h-11 rounded-xl bg-card pl-9 text-base"
          />
        </div>
        <div className="flex gap-2">
          {filters.map((f) => (
            <button
              key={f.id}
              onClick={() => setSearch({ stock: f.id })}
              className={cn(
                "rounded-full border px-3.5 py-1 text-sm font-medium transition-colors",
                filter === f.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        {prices.length > 1 && (
          <div
            className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none]"
            aria-label="দাম অনুযায়ী"
          >
            <PriceChip active={priceFilter === null} onClick={() => setSearch({ price: 0 })}>
              সব দাম
            </PriceChip>
            {prices.map((pr) => (
              <PriceChip
                key={pr}
                active={priceFilter === pr}
                onClick={() => setSearch({ price: pr })}
              >
                {formatTaka(pr)}
              </PriceChip>
            ))}
          </div>
        )}
        {isFiltered && !isLoading && !isError && filtered.length > 0 && (
          <p className="px-1 text-xs text-muted-foreground">
            এই ফিল্টারে:{" "}
            <span className="font-semibold tabular-nums text-foreground">
              {formatNumber(filteredSummary.count)}টি
            </span>{" "}
            ডিজাইন ·{" "}
            <span className="font-semibold tabular-nums text-foreground">
              {formatNumber(filteredSummary.stock)}
            </span>{" "}
            পিস ·{" "}
            <span className="font-semibold tabular-nums text-foreground">
              {formatTaka(filteredSummary.value)}
            </span>
          </p>
        )}
      </div>

      <main className="space-y-3 px-4">
        {isLoading ? (
          <div className="space-y-3" role="status" aria-label="লোড হচ্ছে">
            {Array.from({ length: 5 }).map((_, i) => (
              <ProductCardSkeleton key={i} />
            ))}
          </div>
        ) : isError ? (
          <div className="py-16 text-center">
            <p className="text-muted-foreground">লোড করা যায়নি।</p>
            <Button variant="outline" className="mt-3" onClick={() => refetch()}>
              আবার চেষ্টা করুন
            </Button>
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center py-16 text-center text-muted-foreground">
            <PackageOpen className="size-12" />
            <p className="mt-3 font-medium text-foreground">
              {products.length === 0 ? "এখনো কোনো পণ্য যোগ করা হয়নি" : "কিছু পাওয়া যায়নি"}
            </p>
            {products.length === 0 && isAdmin && (
              <Button className="mt-4" onClick={openNew}>
                <Plus /> প্রথম পণ্য যোগ করুন
              </Button>
            )}
          </div>
        ) : (
          visible.map((p, i) => (
            <ProductCard
              key={p.id}
              product={p}
              index={i}
              busy={busyId === p.id}
              isAdmin={isAdmin}
              onEdit={() => {
                if (!isAdmin) return;
                setEditing(p);
                setDialogOpen(true);
              }}
              onDelete={() => {
                if (!isAdmin) return;
                setDeleting(p);
              }}
              onStep={(v, delta) => {
                if (!isAdmin) return;
                stepStock(p, v, delta);
              }}
            />
          ))
        )}
      </main>

      {!isLoading && !isError && filtered.length > 0 && (
        <nav className="mt-5 space-y-2 px-4" aria-label="পৃষ্ঠা">
          <p className="text-center text-xs text-muted-foreground">
            {formatNumber(filtered.length)}টির মধ্যে {formatNumber((page - 1) * PAGE_SIZE + 1)}–
            {formatNumber((page - 1) * PAGE_SIZE + visible.length)} দেখানো হচ্ছে
          </p>
          {pageCount > 1 && (
            <div className="flex items-center justify-center gap-1.5">
              <Button
                variant="outline"
                size="icon"
                className="size-10 rounded-xl"
                disabled={page <= 1}
                onClick={() => goToPage(page - 1)}
                aria-label="আগের পৃষ্ঠা"
              >
                <ChevronLeft />
              </Button>
              {pageList(page, pageCount).map((n, i) =>
                n === "gap" ? (
                  <span key={`gap-${i}`} className="px-1 text-muted-foreground">
                    …
                  </span>
                ) : (
                  <button
                    key={n}
                    onClick={() => goToPage(n)}
                    aria-current={n === page ? "page" : undefined}
                    className={cn(
                      "size-10 rounded-xl border text-sm font-semibold tabular-nums transition-colors",
                      n === page
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-input bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {formatNumber(n)}
                  </button>
                ),
              )}
              <Button
                variant="outline"
                size="icon"
                className="size-10 rounded-xl"
                disabled={page >= pageCount}
                onClick={() => goToPage(page + 1)}
                aria-label="পরের পৃষ্ঠা"
              >
                <ChevronRight />
              </Button>
            </div>
          )}
        </nav>
      )}

      {isAdmin ? (
        <div className="fixed inset-x-0 bottom-5 z-20 flex justify-center gap-2">
          <Button variant="fab" size="fab" onClick={openNew}>
            <Plus className="!size-5" /> নতুন পণ্য
          </Button>
          <Button
            variant="fab"
            size="fab"
            className="bg-emerald-700 hover:bg-emerald-800"
            onClick={() => setOrderDialogOpen(true)}
          >
            <ShoppingBag className="!size-5" /> নতুন অর্ডার
          </Button>
        </div>
      ) : (
        <div className="fixed inset-x-0 bottom-5 z-20 flex justify-center">
          <Button
            variant="fab"
            size="fab"
            className="bg-emerald-700 hover:bg-emerald-800"
            onClick={() => setOrderDialogOpen(true)}
          >
            <ShoppingBag className="!size-5" /> নতুন অর্ডার এন্ট্রি
          </Button>
        </div>
      )}

      <OrderEntryDialog
        open={orderDialogOpen}
        onOpenChange={setOrderDialogOpen}
      />

      <ProductDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        product={editing}
        onSaved={invalidate}
      />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>মুছে ফেলবেন?</AlertDialogTitle>
            <AlertDialogDescription>
              “{deleting?.name}” পুরোপুরি মুছে যাবে, ফেরত আনা যাবে না।
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>না</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                if (deleting) deleteMutation.mutate(deleting);
              }}
            >
              {deleteMutation.isPending && <Loader2 className="animate-spin" />}
              হ্যাঁ, মুছুন
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Stat({
  label,
  value,
  highlight,
  loading,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  loading?: boolean;
}) {
  return (
    <div className="rounded-2xl border bg-card p-3 text-center shadow-card">
      {loading ? (
        <div className="flex h-8 items-center justify-center">
          <Skeleton className="h-6 w-12 rounded-md" />
        </div>
      ) : (
        <p
          className={cn("font-display text-2xl", highlight ? "text-destructive" : "text-foreground")}
        >
          {value}
        </p>
      )}
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function ProductCardSkeleton() {
  return (
    <article className="flex gap-3 rounded-2xl border bg-card p-3 shadow-card animate-pulse">
      <div className="aspect-square w-24 shrink-0 self-start overflow-hidden rounded-xl bg-muted sm:w-28">
        <Skeleton className="size-full rounded-xl" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5 space-y-2">
        <div className="space-y-1.5">
          <Skeleton className="h-4.5 w-4/5 rounded-md" />
          <Skeleton className="h-3.5 w-1/2 rounded-md" />
        </div>
        <div className="mt-2 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-1">
              <Skeleton className="h-3 w-12 rounded" />
              <Skeleton className="h-5 w-16 rounded" />
            </div>
            <div className="flex items-center gap-1.5">
              <Skeleton className="size-8 rounded-lg" />
              <Skeleton className="h-5 w-6 rounded" />
              <Skeleton className="size-8 rounded-lg" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-1">
              <Skeleton className="h-3 w-14 rounded" />
              <Skeleton className="h-5 w-16 rounded" />
            </div>
            <div className="flex items-center gap-1.5">
              <Skeleton className="size-8 rounded-lg" />
              <Skeleton className="h-5 w-6 rounded" />
              <Skeleton className="size-8 rounded-lg" />
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function PriceChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-sm font-medium tabular-nums transition-colors",
        active
          ? "border-accent-foreground/30 bg-accent text-accent-foreground"
          : "border-input bg-card text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
