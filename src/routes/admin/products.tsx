import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, ImagePlus, X, Loader2, Package, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { supabase } from "@/integrations/supabase/client";
import {
  productsQueryKey,
  fetchProductsWithDetails,
  syncProductVariants,
  uploadProductImage,
  removeProductImage,
  formatTaka,
  formatNumber,
} from "@/lib/products";
import { categoriesQueryKey, type Category } from "@/lib/types";

export const Route = createFileRoute("/admin/products")({
  component: AdminProductsPage,
});

type VariantInput = {
  id?: string;
  size_label: string;
  price: string;
  stock: string;
};

const PAGE_SIZE = 24;

function AdminProductsPage() {
  const qc = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<any | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim().toLowerCase());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  // Form states
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [description, setDescription] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [variants, setVariants] = useState<VariantInput[]>([
    { size_label: "স্ট্যান্ডার্ড", price: "", stock: "" },
  ]);
  const fileRef = useRef<HTMLInputElement>(null);

  // Fetch categories
  const { data: categories = [] } = useQuery({
    queryKey: categoriesQueryKey,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("categories")
        .select("*")
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Category[];
    },
  });

  // Fetch products with variants, categories, and signed URLs using canonical queryFn
  const { data: products = [], isLoading } = useQuery({
    queryKey: productsQueryKey,
    queryFn: fetchProductsWithDetails,
  });

  const filteredProducts = useMemo(() => {
    if (!debouncedSearch) return products;
    return products.filter((p: any) =>
      String(p.name ?? "").toLowerCase().includes(debouncedSearch) ||
      String(p.category?.name ?? "").toLowerCase().includes(debouncedSearch),
    );
  }, [products, debouncedSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedProducts = useMemo(
    () => filteredProducts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredProducts, safePage],
  );

  const openNew = () => {
    setEditingProduct(null);
    setName("");
    setCategoryId(categories[0]?.id || "");
    setDescription("");
    setNote("");
    setFile(null);
    setPreview(null);
    setVariants([
      { size_label: "স্ট্যান্ডার্ড", price: "", stock: "" },
    ]);
    setDialogOpen(true);
  };

  const openEdit = (p: any) => {
    setEditingProduct(p);
    setName(p.name);
    setCategoryId(p.category_id || "");
    setDescription(p.description || "");
    setNote(p.note || "");
    setFile(null);
    setPreview(p.imageSrc ?? p.thumbSrc ?? null);

    if (p.variants && p.variants.length > 0) {
      setVariants(
        p.variants.map((v: any) => ({
          id: v.id,
          size_label: v.size_label,
          price: String(v.price || 0),
          stock: String(v.stock || 0),
        }))
      );
    } else {
      setVariants([
        { size_label: "স্ট্যান্ডার্ড", price: String(p.price || 0), stock: String(p.stock || 0) },
      ]);
    }
    setDialogOpen(true);
  };

  const handleVariantChange = (index: number, field: keyof VariantInput, val: string) => {
    setVariants((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: val };
      return copy;
    });
  };

  const addVariantRow = () => {
    setVariants((prev) => [...prev, { size_label: "", price: "", stock: "" }]);
  };

  const removeVariantRow = (index: number) => {
    if (variants.length <= 1) return;
    setVariants((prev) => prev.filter((_, i) => i !== index));
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const trimmedName = name.trim();
      if (!trimmedName) throw new Error("পণ্যের নাম আবশ্যক");
      if (variants.length === 0) throw new Error("কমপক্ষে একটি সাইজ/ভ্যারিয়েন্ট থাকতে হবে");

      let uploadedPath = editingProduct?.image_url || null;
      if (file) {
        uploadedPath = await uploadProductImage(file);
      }

      // First variant price & total variant stock
      const firstPrice = Number(variants[0].price || 0);
      const totalStock = variants.reduce((sum, v) => sum + Math.max(0, Number(v.stock || 0)), 0);

      const productPayload = {
        name: trimmedName,
        category_id: categoryId || null,
        description: description.trim() || null,
        note: note.trim() || null,
        image_url: uploadedPath,
        price: firstPrice,
        stock: totalStock,
      };

      let productId = editingProduct?.id;

      if (editingProduct) {
        const { error: updErr } = await (supabase as any)
          .from("products")
          .update(productPayload)
          .eq("id", productId);
        if (updErr) throw updErr;
      } else {
        const { data: newProd, error: insErr } = await (supabase as any)
          .from("products")
          .insert(productPayload)
          .select("id")
          .single();
        if (insErr) throw insErr;
        productId = newProd.id;
      }

      // Safely sync variants without wiping existing variant UUIDs
      await syncProductVariants(productId, variants);
    },
    onSuccess: () => {
      toast.success(editingProduct ? "পণ্য আপডেট হয়েছে" : "নতুন পণ্য যোগ হয়েছে");
      qc.invalidateQueries({ queryKey: productsQueryKey });
      setDialogOpen(false);
    },
    onError: (err: any) => {
      toast.error(err.message || "সংরক্ষণ করা যায়নি");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (prod: any) => {
      // order_items.product_id is required, so linked order lines must be
      // removed before the product and variant rows can be deleted.
      const { error: itemsError } = await (supabase as any)
        .from("order_items")
        .delete()
        .eq("product_id", prod.id);
      if (itemsError) throw itemsError;

      const { error: variantsError } = await (supabase as any)
        .from("product_variants")
        .delete()
        .eq("product_id", prod.id);
      if (variantsError) throw variantsError;

      const { error } = await (supabase as any).from("products").delete().eq("id", prod.id);
      if (error) throw error;
      if (prod.image_url) {
        await removeProductImage(prod.image_url).catch(() => {});
      }
    },
    onSuccess: (_result, deletedProduct) => {
      toast.success("পণ্য মুছে ফেলা হয়েছে");
      setDeletingProduct(null);
      qc.setQueryData(productsQueryKey, (current: any[] | undefined) =>
        current?.filter((product) => product.id !== deletedProduct.id),
      );
      void qc.invalidateQueries({ queryKey: productsQueryKey, refetchType: "active" });
    },
    onError: (err: any) => toast.error(err.message || "পণ্য মুছে ফেলা সম্ভব হয়নি"),
  });

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">পণ্য ম্যানেজমেন্ট</h1>
          <p className="text-sm text-muted-foreground">
            মোট পণ্য: {formatNumber(filteredProducts.length)} টি
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="পণ্য খুঁজুন..."
              className="h-9 pl-9 text-xs"
            />
          </div>
          <Button onClick={openNew} size="sm" className="shrink-0">
            <Plus className="size-4" /> নতুন পণ্য যোগ
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-44 w-full rounded-2xl" />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          {debouncedSearch ? "কোনো পণ্য পাওয়া যায়নি।" : "এখনো কোনো পণ্য যোগ করা হয়নি।"}
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginatedProducts.map((p) => {
            const totalPcs = p.variants && p.variants.length > 0
              ? p.variants.reduce((acc: number, v: any) => acc + (v.stock || 0), 0)
              : (p.stock || 0) + (p.stock_no_kol || 0);

            return (
              <Card key={p.id} className="p-4 flex flex-col justify-between space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex gap-3">
                    <div className="size-16 rounded-xl bg-muted overflow-hidden shrink-0 flex items-center justify-center">
                      {p.thumbSrc ?? p.imageSrc ? (
                        <img
                          src={p.thumbSrc ?? p.imageSrc}
                          alt={p.name}
                          loading="lazy"
                          className="size-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = "none";
                          }}
                        />
                      ) : (
                        <Package className="size-7 text-muted-foreground" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground line-clamp-1">{p.name}</p>
                      <Badge variant="secondary" className="text-[10px] mt-0.5">
                        {p.category?.name || "সাধারণ"}
                      </Badge>
                      <p className="text-xs text-muted-foreground mt-1">
                        মোট স্টক: <span className="font-bold text-foreground">{formatNumber(totalPcs)}</span> পিস
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-1 shrink-0">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(p)}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setDeletingProduct(p)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>

                {/* Variants preview */}
                <div className="bg-muted/40 rounded-xl p-2 text-xs space-y-1">
                  <p className="font-medium text-muted-foreground">সাইজ ও দাম:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {p.variants && p.variants.length > 0 ? (
                      p.variants.map((v: any) => (
                        <span key={v.id} className="bg-background border px-2 py-0.5 rounded-md">
                          {v.size_label}: {formatTaka(v.price)} ({v.stock}টি)
                        </span>
                      ))
                    ) : (
                      <span className="bg-background border px-2 py-0.5 rounded-md">
                        স্ট্যান্ডার্ড: {formatTaka(p.price)} ({p.stock}টি)
                      </span>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                <ChevronLeft className="size-4 mr-1" />
                আগের পাতা
              </Button>
              <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                পৃষ্ঠা {formatNumber(safePage)} / {formatNumber(totalPages)}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => {
                  setPage((p) => Math.min(totalPages, p + 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                পরের পাতা
                <ChevronRight className="size-4 ml-1" />
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle>{editingProduct ? "পণ্য এডিট করুন" : "নতুন পণ্য যোগ করুন"}</DialogTitle>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            {/* Image upload */}
            <div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setFile(f);
                    setPreview(URL.createObjectURL(f));
                  }
                }}
              />
              {preview ? (
                <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-muted border">
                  <img src={preview} alt="preview" className="size-full object-cover" />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="absolute bottom-2 right-2"
                    onClick={() => fileRef.current?.click()}
                  >
                    ছবি পরিবর্তন
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-muted/40 hover:bg-muted text-muted-foreground"
                >
                  <ImagePlus className="size-7" />
                  <span className="text-xs font-medium">পণ্যের ছবি আপলোড করুন</span>
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>পণ্যের নাম</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="যেমন: কটন থ্রি-পিস, সিল্ক শাড়ি"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>ক্যাটাগরি</Label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
              >
                <option value="">ক্যাটাগরি নির্বাচন করুন</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Dynamic variants / sizes */}
            <div className="space-y-2 border rounded-xl p-3 bg-muted/20">
              <div className="flex items-center justify-between">
                <Label className="font-bold">সাইজ / ভ্যারিয়েন্ট ও স্টক</Label>
                <Button type="button" size="sm" variant="outline" onClick={addVariantRow}>
                  <Plus className="size-3.5 mr-1" /> সাইজ যোগ
                </Button>
              </div>

              <div className="space-y-2">
                {variants.map((v, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <Input
                      placeholder="সাইজ (Queen / M / L)"
                      className="flex-1"
                      value={v.size_label}
                      onChange={(e) => handleVariantChange(i, "size_label", e.target.value)}
                      required
                    />
                    <Input
                      type="number"
                      placeholder="দাম ৳"
                      className="w-24"
                      value={v.price}
                      onChange={(e) => handleVariantChange(i, "price", e.target.value)}
                      required
                    />
                    <Input
                      type="number"
                      placeholder="স্টক"
                      className="w-20"
                      value={v.stock}
                      onChange={(e) => handleVariantChange(i, "stock", e.target.value)}
                      required
                    />
                    {variants.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-destructive shrink-0"
                        onClick={() => removeVariantRow(i)}
                      >
                        <X className="size-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                বাতিল
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending && <Loader2 className="size-4 animate-spin mr-1" />}
                {editingProduct ? "আপডেট করুন" : "যোগ করুন"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog
        open={!!deletingProduct}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeletingProduct(null);
        }}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>পণ্যটি মুছে ফেলতে চান?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deletingProduct?.name}" এবং এই পণ্যের অর্ডার লাইনের তথ্য স্থায়ীভাবে মুছে যাবে।
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>না</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(deletingProduct)}
            >
              হ্যাঁ, মুছুন
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
