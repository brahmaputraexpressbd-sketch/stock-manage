import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, PackageOpen, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { supabase } from "@/integrations/supabase/client";
import {
  fetchProducts,
  formatNumber,
  formatTaka,
  productsQueryKey,
  removeProductImage,
  stockStatus,
  type Product,
} from "@/lib/products";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Worny's World — বেডশিট, দাম ও স্টক" },
      { name: "description", content: "ছবিসহ বেডশিটের নাম, দাম, স্টক আর নোট এক জায়গায় লিখে রাখুন ও আপডেট করুন।" },
      { property: "og:title", content: "Worny's World — বেডশিট, দাম ও স্টক" },
      { property: "og:description", content: "ছবিসহ বেডশিটের নাম, দাম, স্টক আর নোট এক জায়গায় লিখে রাখুন ও আপডেট করুন।" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

type Filter = "all" | "low" | "out";
const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "সব" },
  { id: "low", label: "কম স্টক" },
  { id: "out", label: "স্টক শেষ" },
];

function Index() {
  const qc = useQueryClient();
  const { data: products = [], isLoading, isError, refetch } = useQuery({
    queryKey: productsQueryKey,
    queryFn: fetchProducts,
  });

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<Product | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const invalidate = () => qc.invalidateQueries({ queryKey: productsQueryKey });

  const stepMutation = useMutation({
    mutationFn: async ({ p, delta }: { p: Product; delta: number }) => {
      const next = Math.max(0, p.stock + delta);
      const { error } = await supabase.from("products").update({ stock: next }).eq("id", p.id);
      if (error) throw error;
      return next;
    },
    onMutate: ({ p, delta }) => {
      setBusyId(p.id);
      qc.setQueryData<Product[]>(productsQueryKey, (old) =>
        old?.map((x) => (x.id === p.id ? { ...x, stock: Math.max(0, x.stock + delta) } : x)),
      );
    },
    onError: () => {
      toast.error("স্টক আপডেট হয়নি");
      invalidate();
    },
    onSettled: () => setBusyId(null),
  });

  const deleteMutation = useMutation({
    mutationFn: async (p: Product) => {
      const { error } = await supabase.from("products").delete().eq("id", p.id);
      if (error) throw error;
      await removeProductImage(p.image_url);
    },
    onSuccess: () => {
      toast.success("মুছে ফেলা হয়েছে");
      invalidate();
    },
    onError: () => toast.error("মোছা যায়নি"),
    onSettled: () => setDeleting(null),
  });

  const stats = useMemo(() => {
    const totalStock = products.reduce((s, p) => s + p.stock, 0);
    const value = products.reduce((s, p) => s + p.stock * Number(p.price), 0);
    const low = products.filter((p) => stockStatus(p.stock) !== "ok").length;
    return { count: products.length, totalStock, value, low };
  }, [products]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q)) return false;
      const st = stockStatus(p.stock);
      if (filter === "low") return st === "low";
      if (filter === "out") return st === "out";
      return true;
    });
  }, [products, query, filter]);

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  return (
    <div className="mx-auto min-h-screen max-w-2xl pb-28">
      <header className="bg-hero px-5 pb-16 pt-8 text-primary-foreground sm:rounded-b-3xl">
        <p className="text-sm opacity-80">বেডশিট কালেকশন</p>
        <h1 className="font-display text-4xl tracking-tight">Worny's World</h1>
        <p className="mt-1 text-sm opacity-80">প্রতিটা বেডশিটের নাম, দাম, স্টক — আর ভুলবেন না।</p>
      </header>

      <section className="-mt-11 grid grid-cols-3 gap-2 px-4">
        <Stat label="বেডশিট" value={formatNumber(stats.count)} />
        <Stat label="মোট স্টক" value={formatNumber(stats.totalStock)} />
        <Stat label="কম/শেষ" value={formatNumber(stats.low)} highlight={stats.low > 0} />
      </section>
      <p className="mt-2 px-5 text-sm text-muted-foreground">
        স্টকের মোট দাম: <span className="font-semibold text-foreground">{formatTaka(stats.value)}</span>
      </p>

      <div className="sticky top-0 z-10 mt-3 space-y-2 bg-background/90 px-4 py-3 backdrop-blur">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="বেডশিট খুঁজুন…"
            className="h-11 rounded-xl bg-card pl-9 text-base"
          />
        </div>
        <div className="flex gap-2">
          {filters.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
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
      </div>

      <main className="space-y-3 px-4">
        {isLoading ? (
          <div className="flex justify-center py-16 text-muted-foreground">
            <Loader2 className="size-6 animate-spin" />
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
              {products.length === 0 ? "এখনো কোনো বেডশিট যোগ করা হয়নি" : "কিছু পাওয়া যায়নি"}
            </p>
            {products.length === 0 && (
              <Button className="mt-4" onClick={openNew}>
                <Plus /> প্রথম বেডশিট যোগ করুন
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
              onEdit={() => {
                setEditing(p);
                setDialogOpen(true);
              }}
              onDelete={() => setDeleting(p)}
              onStep={(delta) => stepMutation.mutate({ p, delta })}
            />
          ))
        )}
      </main>

      <div className="fixed inset-x-0 bottom-5 z-20 flex justify-center">
        <Button variant="fab" size="fab" onClick={openNew}>
          <Plus className="!size-5" /> নতুন বেডশিট
        </Button>
      </div>

      <ProductDialog open={dialogOpen} onOpenChange={setDialogOpen} product={editing} onSaved={invalidate} />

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

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="rounded-2xl border bg-card p-3 text-center shadow-card">
      <p className={cn("font-display text-2xl", highlight ? "text-destructive" : "text-foreground")}>{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
