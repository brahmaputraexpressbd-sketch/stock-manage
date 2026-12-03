import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ImagePlus, Loader2, Plus, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { removeProductImage, uploadProductImage, type Product } from "@/lib/products";
import { useAuthSession } from "@/lib/auth-session";
import { recordActivity } from "@/lib/activity-log";
import { categoriesQueryKey, type Category } from "@/lib/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product | null;
  onSaved: () => void;
};

type VariantRow = {
  id?: string;
  size_label: string;
  price: string;
  stock: string;
};

export function ProductDialog({ open, onOpenChange, product, onSaved }: Props) {
  const { userName } = useAuthSession();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const [description, setDescription] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [variants, setVariants] = useState<VariantRow[]>([
    { size_label: "স্ট্যান্ডার্ড", price: "", stock: "" },
  ]);
  const fileRef = useRef<HTMLInputElement>(null);

  // Categories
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

  const isBedsheetCategory = (catId: string, catList: Category[] = categories) => {
    const cat = catList.find((c) => c.id === catId);
    if (!cat) return false;
    const text = `${cat.name} ${cat.slug}`.toLowerCase();
    return text.includes("বেডশিট") || text.includes("bedsheet") || text.includes("bed-sheet") || text.includes("bedshit");
  };

  useEffect(() => {
    if (!open) return;
    const initialCatId = (product as any)?.category_id ?? (categories[0]?.id || "");
    setName(product?.name ?? "");
    setCategoryId(initialCatId);
    setDescription((product as any)?.description ?? "");
    setNote(product?.note ?? "");
    setFile(null);
    setPreview(product?.imageSrc ?? null);
    setRemoveImage(false);

    // Load existing variants if available
    const prodVariants = (product as any)?.variants;
    if (prodVariants && Array.isArray(prodVariants) && prodVariants.length > 0) {
      setVariants(
        prodVariants.map((v: any) => ({
          id: v.id,
          size_label: v.size_label || "",
          price: String(v.price ?? 0),
          stock: String(v.stock ?? 0),
        }))
      );
    } else if (product) {
      // Fallback (also check legacy price_no_kol)
      const list: VariantRow[] = [
        {
          size_label: product.price_no_kol != null ? "কোল সহ" : "স্ট্যান্ডার্ড",
          price: String(product.price || 0),
          stock: String(product.stock || 0),
        },
      ];
      if (product.price_no_kol != null) {
        list.push({
          size_label: "কোল ছাড়া",
          price: String(product.price_no_kol || 0),
          stock: String(product.stock_no_kol || 0),
        });
      }
      setVariants(list);
    } else if (isBedsheetCategory(initialCatId, categories)) {
      setVariants([
        { size_label: "কোল সহ", price: "", stock: "" },
        { size_label: "কোল ছাড়া", price: "", stock: "" },
      ]);
    } else {
      setVariants([{ size_label: "স্ট্যান্ডার্ড", price: "", stock: "" }]);
    }
  }, [open, product, categories]);

  const handleCategoryChange = (newCatId: string) => {
    setCategoryId(newCatId);
    if (!product && isBedsheetCategory(newCatId)) {
      const isUntouchedDefault =
        variants.length === 1 &&
        variants[0].size_label === "স্ট্যান্ডার্ড" &&
        !variants[0].price &&
        !variants[0].stock;
      if (isUntouchedDefault) {
        setVariants([
          { size_label: "কোল সহ", price: "", stock: "" },
          { size_label: "কোল ছাড়া", price: "", stock: "" },
        ]);
      }
    }
  };

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const addVariantRow = () => {
    setVariants((prev) => [...prev, { size_label: "", price: "", stock: "" }]);
  };

  const removeVariantRow = (index: number) => {
    if (variants.length <= 1) return;
    setVariants((prev) => prev.filter((_, i) => i !== index));
  };

  const updateVariant = (index: number, field: keyof VariantRow, value: string) => {
    setVariants((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("পণ্যের নাম লিখুন");
      return;
    }

    if (variants.length === 0) {
      toast.error("কমপক্ষে একটি সাইজ বা ভ্যারিয়েন্ট যোগ করুন");
      return;
    }

    setSaving(true);
    try {
      let imagePath = product?.image_url ?? null;
      const oldPath = product?.image_url ?? null;

      if (file) {
        try {
          imagePath = await uploadProductImage(file);
        } catch {
          // Upload failed, continue without blocking
        }
      } else if (removeImage) {
        imagePath = null;
      }

      const firstPrice = Number(variants[0].price || 0);
      const totalVariantStock = variants.reduce((sum, v) => sum + Number(v.stock || 0), 0);
      const noKolVariant = variants.find((v) => v.size_label.trim() === "কোল ছাড়া");

      const payload = {
        name: trimmed,
        category_id: categoryId || null,
        description: description.trim() || null,
        note: note.trim() || null,
        price: firstPrice,
        stock: totalVariantStock,
        price_no_kol: noKolVariant ? Number(noKolVariant.price || 0) : null,
        stock_no_kol: noKolVariant ? Number(noKolVariant.stock || 0) : 0,
        image_url: imagePath,
      };

      let productId = product?.id;

      if (product) {
        const { error } = await (supabase as any).from("products").update(payload).eq("id", product.id);
        if (error) throw error;
      } else {
        const { data: newProd, error } = await (supabase as any).from("products").insert(payload).select("id").single();
        if (error) throw error;
        productId = newProd.id;
      }

      // Sync variants
      if (productId) {
        await (supabase as any).from("product_variants").delete().eq("product_id", productId);
        const variantInserts = variants.map((v, i) => ({
          product_id: productId,
          size_label: v.size_label.trim() || `সাইজ ${i + 1}`,
          price: Number(v.price || 0),
          stock: Number(v.stock || 0),
          sort_order: i,
        }));
        await (supabase as any).from("product_variants").insert(variantInserts);
      }

      if (oldPath && oldPath !== imagePath) {
        await removeProductImage(oldPath).catch(() => {});
      }

      await recordActivity(`${userName || "Admin"} ${product ? "সম্পাদনা করেছেন" : "যোগ করেছেন"}: ${trimmed}`);

      toast.success(product ? "পণ্য আপডেট হয়েছে" : "পণ্য সফলভাবে যোগ হয়েছে");
      onSaved();
      onOpenChange(false);
    } catch (err: any) {
      console.error(err);
      toast.error("সংরক্ষণ করা যায়নি, আবার চেষ্টা করুন");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl border-[#E5E1D5] bg-[#F7F5EE] p-0 sm:max-w-lg">
        {/* Dark Green Header Bar matching mockup */}
        <DialogHeader className="sticky top-0 z-10 flex flex-row items-center gap-3 bg-[#0B462B] px-4 py-3 text-white space-y-0">
          <button
            type="button"
            onClick={() => !saving && onOpenChange(false)}
            className="flex size-8 items-center justify-center rounded-full hover:bg-white/15 transition"
            aria-label="ফিরে যান"
          >
            <ArrowLeft className="size-4 text-white" />
          </button>
          <div className="text-left">
            <DialogTitle className="font-display text-lg font-bold text-white">
              {product ? "পণ্য আপডেট করুন" : "নতুন পণ্য যোগ করুন"}
            </DialogTitle>
            <DialogDescription className="sr-only">
              পণ্যের ছবি, নাম, সাইজ, দাম ও স্টক তথ্য দিন।
            </DialogDescription>
          </div>
        </DialogHeader>

        <form onSubmit={save} className="p-4 space-y-4">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                setFile(f);
                setRemoveImage(false);
              }
            }}
          />

          {/* Two-column top layout matching mockup: Left image + upload button, Right name + category */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[148px_1fr]">
            <div className="space-y-2">
              {preview ? (
                <div className="relative overflow-hidden rounded-xl border border-[#E5E1D5] bg-white aspect-square">
                  <img src={preview} alt="পণ্য" className="size-full object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setFile(null);
                      setPreview(null);
                      setRemoveImage(true);
                    }}
                    className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                    aria-label="ছবি সরান"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex aspect-square w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#D6D1C2] bg-white text-slate-400 hover:border-[#0B462B] hover:text-[#0B462B] transition-colors"
                >
                  <ImagePlus className="size-7" />
                  <span className="font-medium text-[11px]">পণ্যের ছবি</span>
                </button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={() => fileRef.current?.click()}
                className="w-full h-9 rounded-lg bg-[#0B462B] hover:bg-[#135D3A] text-white text-xs font-semibold gap-1.5"
              >
                <Upload className="size-3.5" /> ছবি আপলোড
              </Button>
            </div>

            <div className="space-y-3">
              {/* Name */}
              <div className="space-y-1">
                <Label htmlFor="p-name" className="text-xs font-semibold text-slate-700">
                  পণ্যের নাম *
                </Label>
                <Input
                  id="p-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="যেমন: বেডশিট, কটন থ্রি-পিস"
                  className="h-10 rounded-lg bg-white border-[#E5E1D5]"
                />
              </div>

              {/* Category */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-slate-700">ক্যাটাগরি</Label>
                  <button
                    type="button"
                    className="text-[11px] text-[#0B462B] font-semibold hover:underline flex items-center gap-0.5"
                    onClick={() => {
                      setAddingCategory((prev) => !prev);
                      setNewCategoryName("");
                    }}
                  >
                    {addingCategory ? (
                      <>
                        <X className="size-3" /> বাতিল
                      </>
                    ) : (
                      <>
                        <Plus className="size-3" /> নতুন
                      </>
                    )}
                  </button>
                </div>
                {addingCategory ? (
                  <div className="flex items-center gap-1.5">
                    <Input
                      autoFocus
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="ক্যাটাগরির নাম (যেমন: হুডি)"
                      className="h-10 flex-1 rounded-lg bg-white border-[#E5E1D5] text-xs"
                      onKeyDown={async (e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const trimmed = newCategoryName.trim();
                          if (!trimmed || savingCategory) return;
                          setSavingCategory(true);
                          try {
                            const slug = `${trimmed.toLowerCase().replace(/\s+/g, "-")}-${Date.now().toString(36)}`;
                            const { data, error } = await (supabase as any)
                              .from("categories")
                              .insert({ name: trimmed, slug, sort_order: categories.length + 1 })
                              .select()
                              .single();
                            if (error) throw error;
                            await qc.invalidateQueries({ queryKey: categoriesQueryKey });
                            if (data?.id) setCategoryId(data.id);
                            setAddingCategory(false);
                            setNewCategoryName("");
                            toast.success(`'${trimmed}' ক্যাটাগরি যোগ হয়েছে`);
                          } catch {
                            toast.error("ক্যাটাগরি যোগ করা যায়নি");
                          } finally {
                            setSavingCategory(false);
                          }
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={savingCategory || !newCategoryName.trim()}
                      className="h-10 rounded-lg bg-[#0B462B] hover:bg-[#135D3A] text-white text-xs font-semibold px-3"
                      onClick={async () => {
                        const trimmed = newCategoryName.trim();
                        if (!trimmed) return;
                        setSavingCategory(true);
                        try {
                          const slug = `${trimmed.toLowerCase().replace(/\s+/g, "-")}-${Date.now().toString(36)}`;
                          const { data, error } = await (supabase as any)
                            .from("categories")
                            .insert({ name: trimmed, slug, sort_order: categories.length + 1 })
                            .select()
                            .single();
                          if (error) throw error;
                          await qc.invalidateQueries({ queryKey: categoriesQueryKey });
                          if (data?.id) setCategoryId(data.id);
                          setAddingCategory(false);
                          setNewCategoryName("");
                          toast.success(`'${trimmed}' ক্যাটাগরি যোগ হয়েছে`);
                        } catch {
                          toast.error("ক্যাটাগরি যোগ করা যায়নি");
                        } finally {
                          setSavingCategory(false);
                        }
                      }}
                    >
                      {savingCategory ? <Loader2 className="size-3.5 animate-spin" /> : "যোগ"}
                    </Button>
                  </div>
                ) : (
                  <select
                    value={categoryId}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#E5E1D5] bg-white text-sm"
                  >
                    <option value="">ক্যাটাগরি নির্বাচন করুন</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>

          {/* Dynamic Variants: Sizes, Price & Stock */}
          <fieldset className="space-y-2.5 rounded-xl border p-3 bg-muted/20">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <legend className="px-1 text-xs font-bold text-slate-700 uppercase">
                সাইজ / ভ্যারিয়েন্ট ও স্টক
              </legend>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px] border-[#0B462B]/30 text-[#0B462B] hover:bg-emerald-50"
                  onClick={() =>
                    setVariants([
                      { size_label: "কোল সহ", price: "", stock: "" },
                      { size_label: "কোল ছাড়া", price: "", stock: "" },
                    ])
                  }
                >
                  কোল সহ / ছাড়া
                </Button>
                <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={addVariantRow}>
                  <Plus className="size-3.5 mr-1" /> সাইজ যোগ
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              {variants.map((v, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    placeholder="সাইজ (Queen / M / 42)"
                    value={v.size_label}
                    onChange={(e) => updateVariant(idx, "size_label", e.target.value)}
                    className="flex-1 h-9 text-xs"
                    required
                  />
                  <Input
                    type="number"
                    placeholder="দাম ৳"
                    value={v.price}
                    onChange={(e) => updateVariant(idx, "price", e.target.value)}
                    className="w-20 h-9 text-xs"
                    required
                  />
                  <Input
                    type="number"
                    placeholder="স্টক"
                    value={v.stock}
                    onChange={(e) => updateVariant(idx, "stock", e.target.value)}
                    className="w-16 h-9 text-xs text-center"
                    required
                  />
                  {variants.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 text-destructive shrink-0"
                      onClick={() => removeVariantRow(idx)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground px-1">
              যেমন: থ্রি-পিসের জন্য S, M, L বা জুতার জন্য 39, 40, 41 দিয়ে আলাদা দাম ও স্টক বসান।
            </p>
          </fieldset>

          {/* Description */}
          <div className="space-y-1">
            <Label htmlFor="p-desc">বিবরণ / নোট (ঐচ্ছিক)</Label>
            <Input
              id="p-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="পণ্যের উপাদান, ফেব্রিক্স বা স্পেশাল নোট"
              className="h-10 text-xs"
            />
          </div>

          <DialogFooter className="gap-2 pt-1">
            <Button
              type="submit"
              className="w-full h-11 rounded-xl text-sm font-bold bg-[#0B462B] hover:bg-[#135D3A] text-white shadow-sm"
              disabled={saving}
            >
              {saving ? (
                <Loader2 className="animate-spin size-4 mr-1.5" />
              ) : (
                <Plus className="size-4 mr-1.5" />
              )}
              {product ? "আপডেট করুন" : "যোগ করুন"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
