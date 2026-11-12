import { useEffect, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Minus, Package, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
import { ProductDialog } from "@/components/products/ProductDialog";
import { statusStyle } from "@/components/products/ProductCard";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchProduct,
  formatNumber,
  formatTaka,
  productQueryKey,
  productsQueryKey,
  removeProductImage,
  stockStatus,
  storageQueryKey,
  type Product,
} from "@/lib/products";
import { variantsOf, type Variant } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/products/$id")({
  head: () => ({
    meta: [
      { title: "বেডশিটের বিস্তারিত — Worny's World" },
      { name: "description", content: "বেডশিটের ছবি, দাম, স্টক আর নোট দেখুন ও আপডেট করুন।" },
      { property: "og:title", content: "বেডশিটের বিস্তারিত — Worny's World" },
      { property: "og:description", content: "বেডশিটের ছবি, দাম, স্টক আর নোট দেখুন ও আপডেট করুন।" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProductDetail,
});

const NOTE_MAX = 2000;

function ProductDetail() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const {
    data: product,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: productQueryKey(id),
    queryFn: () => fetchProduct(id),
  });

  const [note, setNote] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (product) setNote(product.note ?? "");
  }, [product?.id, product?.note]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: productsQueryKey });
    qc.invalidateQueries({ queryKey: storageQueryKey });
  };

  const noteMutation = useMutation({
    mutationFn: async (value: string) => {
      const trimmed = value.trim();
      const { error } = await supabase
        .from("products")
        .update({ note: trimmed ? trimmed.slice(0, NOTE_MAX) : null })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("নোট সেভ হয়েছে");
      refresh();
    },
    onError: () => toast.error("নোট সেভ হয়নি"),
  });

  const stepMutation = useMutation({
    mutationFn: async ({ v, next }: { v: Variant; next: number }) => {
      const update = v.stockField === "stock" ? { stock: next } : { stock_no_kol: next };
      const { error } = await supabase.from("products").update(update).eq("id", id);
      if (error) throw error;
    },
    onMutate: ({ v, next }) => {
      qc.setQueryData<Product | null>(productQueryKey(id), (old) =>
        old ? { ...old, [v.stockField]: next } : old,
      );
    },
    onError: () => {
      toast.error("স্টক আপডেট হয়নি");
      refresh();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: productsQueryKey, exact: true }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (p: Product) => {
      const { error } = await supabase.from("products").delete().eq("id", p.id);
      if (error) throw error;
      await removeProductImage(p.image_url);
    },
    onSuccess: () => {
      toast.success("মুছে ফেলা হয়েছে");
      qc.invalidateQueries({ queryKey: productsQueryKey, exact: true });
      qc.invalidateQueries({ queryKey: storageQueryKey });
      navigate({ to: "/" });
    },
    onError: () => toast.error("মোছা যায়নি"),
  });

  const back = (
    <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium">
      <ArrowLeft className="size-4" /> সব বেডশিট
    </Link>
  );

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }

  if (isError || !product) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-10">
        {back}
        <p className="mt-10 text-center text-muted-foreground">
          {isError ? "লোড করা যায়নি।" : "এই বেডশিটটি পাওয়া যায়নি।"}
        </p>
        {isError && (
          <div className="mt-3 text-center">
            <Button variant="outline" onClick={() => refetch()}>
              আবার চেষ্টা করুন
            </Button>
          </div>
        )}
      </div>
    );
  }

  const variants = variantsOf(product);
  const kolVariant = variants.find((v) => v.key === "kol");
  const noKolVariant = variants.find((v) => v.key === "no_kol");

  const renderDetailActiveVariant = (v: Variant) => {
    const isOutOfStock = v.stock <= 0;
    const status = statusStyle[stockStatus(v.stock)];
    return (
      <div key={v.key} className="rounded-2xl border bg-card p-4 shadow-card">
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-semibold">{v.label}</p>
          <p className="font-display text-2xl text-primary">{formatTaka(v.price)}</p>
        </div>
        <div className="mt-2 flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">স্টকে আছে</p>
            <div className="flex items-center gap-2">
              {isOutOfStock ? (
                <span className="text-2xl font-bold text-destructive">নেই</span>
              ) : (
                <span className="text-3xl font-bold tabular-nums">{formatNumber(v.stock)}</span>
              )}
              <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", status.cls)}>
                {status.label}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="stepper"
              size="icon"
              className="size-11"
              disabled={isOutOfStock}
              onClick={() => stepMutation.mutate({ v, next: Math.max(0, v.stock - 1) })}
              aria-label={`${v.label} স্টক কমান`}
            >
              <Minus />
            </Button>
            <Button
              variant="stepper"
              size="icon"
              className="size-11"
              onClick={() => stepMutation.mutate({ v, next: v.stock + 1 })}
              aria-label={`${v.label} স্টক বাড়ান`}
            >
              <Plus />
            </Button>
          </div>
        </div>
      </div>
    );
  };

  const renderDetailMissingVariant = (label: string) => (
    <div key={label} className="rounded-2xl border border-dashed bg-muted/20 p-4 shadow-card">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-semibold text-muted-foreground">{label}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">এই ডিজাইনে {label} অপশনটি নেই</p>
        </div>
        <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
          নেই
        </span>
      </div>
    </div>
  );
  const noteChanged = note.trim() !== (product.note ?? "").trim();

  return (
    <div className="mx-auto min-h-screen max-w-2xl pb-10">
      <div className="relative bg-muted">
        {product.imageSrc ? (
          <img
            src={product.imageSrc}
            alt={product.name}
            decoding="async"
            className="aspect-square w-full object-cover sm:aspect-[4/3]"
          />
        ) : (
          <div className="flex aspect-[4/3] w-full items-center justify-center text-muted-foreground">
            <Package className="size-16" />
          </div>
        )}
        <div className="absolute inset-x-0 top-0 flex justify-between p-4">
          <Button asChild variant="secondary" size="sm" className="rounded-full shadow-card">
            <Link to="/">
              <ArrowLeft /> ফিরে যান
            </Link>
          </Button>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="icon"
              className="rounded-full shadow-card"
              onClick={() => setEditOpen(true)}
              aria-label="এডিট"
            >
              <Pencil />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              className="rounded-full text-destructive shadow-card"
              onClick={() => setConfirmDelete(true)}
              aria-label="মুছুন"
            >
              <Trash2 />
            </Button>
          </div>
        </div>
      </div>

      <div className="animate-rise -mt-6 space-y-4 rounded-t-3xl bg-background px-5 pt-6">
        <h1 className="font-display text-3xl leading-tight">{product.name}</h1>

        {kolVariant ? renderDetailActiveVariant(kolVariant) : renderDetailMissingVariant("কোল সহ")}
        {noKolVariant
          ? renderDetailActiveVariant(noKolVariant)
          : renderDetailMissingVariant("কোল ছাড়া")}
        {variants.length === 1 && (
          <p className="-mt-2 text-xs text-muted-foreground">
            {variants[0] && variants[0].key === "kol"
              ? "কোল ছাড়া দাম যোগ করতে উপরে এডিট বোতাম চাপুন।"
              : "কোল সহ দাম যোগ করতে উপরে এডিট বোতাম চাপুন।"}
          </p>
        )}

        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <label htmlFor="note" className="font-semibold">
            নোট
          </label>
          <p className="text-xs text-muted-foreground">
            যা খুশি লিখে রাখুন — সাইজ, কাপড়, রং, কার কাছ থেকে আনা, ইত্যাদি।
          </p>
          <Textarea
            id="note"
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))}
            placeholder="এখানে নোট লিখুন…"
            className="mt-3 min-h-36 bg-background text-base"
          />
          <div className="mt-2 flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              {formatNumber(note.length)}/{formatNumber(NOTE_MAX)}
            </span>
            <Button
              onClick={() => noteMutation.mutate(note)}
              disabled={!noteChanged || noteMutation.isPending}
            >
              {noteMutation.isPending ? <Loader2 className="animate-spin" /> : <Save />}
              নোট সেভ করুন
            </Button>
          </div>
        </div>
      </div>

      <ProductDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        product={product}
        onSaved={refresh}
      />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>মুছে ফেলবেন?</AlertDialogTitle>
            <AlertDialogDescription>
              “{product.name}” পুরোপুরি মুছে যাবে, ফেরত আনা যাবে না।
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>না</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                deleteMutation.mutate(product);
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
