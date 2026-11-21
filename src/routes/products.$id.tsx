import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Heart,
  Package,
  Pencil,
  Plus,
  Minus,
  ShoppingBag,
  Check,
  ShieldCheck,
  Calendar,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { OrderEntryDialog } from "@/components/orders/OrderEntryDialog";
import { ProductDialog } from "@/components/products/ProductDialog";
import { supabase } from "@/integrations/supabase/client";
import { fetchProduct, formatNumber, formatTaka, productQueryKey, productsQueryKey } from "@/lib/products";
import { useAuthSession } from "@/lib/auth-session";

export const Route = createFileRoute("/products/$id")({
  head: () => ({
    meta: [
      { title: "পণ্যের বিবরণ — ব্রহ্মপুত্র Express" },
      { name: "description", content: "পণ্যের বিস্তারিত তথ্য, সাইজ ও স্টক বিবরণ।" },
    ],
  }),
  component: ProductDetailView,
});

function ProductDetailView() {
  const { id } = Route.useParams();
  const { isAdmin } = useAuthSession();
  const qc = useQueryClient();

  const [selectedVariantIndex, setSelectedVariantIndex] = useState(0);
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);

  const { data: product, isLoading, isError, refetch } = useQuery({
    queryKey: productQueryKey(id),
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("products")
        .select(`
          *,
          category:category_id(*),
          variants:product_variants(*)
        `)
        .eq("id", id)
        .maybeSingle();
      if (error) return fetchProduct(id);
      return data;
    },
  });

  if (isLoading) {
    return (
      <div className="mx-auto min-h-screen max-w-md bg-white p-4 space-y-4">
        <Skeleton className="h-10 w-24 rounded-full" />
        <Skeleton className="aspect-square w-full rounded-3xl" />
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-20 w-full rounded-2xl" />
      </div>
    );
  }

  if (isError || !product) {
    return (
      <div className="mx-auto min-h-screen max-w-md p-6 text-center space-y-4">
        <p className="text-muted-foreground">পণ্যটি পাওয়া যায়নি।</p>
        <Button asChild variant="outline">
          <Link to="/">হোমে ফিরে যান</Link>
        </Button>
      </div>
    );
  }

  const variants = product.variants && product.variants.length > 0 ? product.variants : [];
  const currentVariant = variants[selectedVariantIndex] || {
    size_label: "স্ট্যান্ডার্ড",
    price: product.price || 0,
    stock: product.stock || 0,
  };

  const imageSrc = product.image_url
    ? product.image_url.startsWith("http")
      ? product.image_url
      : `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/product-images/${product.image_url}`
    : null;

  return (
    <div className="mx-auto min-h-screen max-w-md bg-white pb-24 text-slate-800 shadow-2xl relative">
      {/* Top Bar with back & heart */}
      <div className="sticky top-0 z-20 flex items-center justify-between bg-white/90 backdrop-blur px-4 py-3 border-b">
        <Link
          to="/"
          className="flex size-9 items-center justify-center rounded-full bg-slate-100 hover:bg-slate-200 transition"
        >
          <ArrowLeft className="size-5 text-slate-700" />
        </Link>
        <h2 className="font-display font-bold text-base text-slate-800">পণ্যের বিবরণ</h2>
        <button
          type="button"
          className="flex size-9 items-center justify-center rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 transition"
        >
          <Heart className="size-5" />
        </button>
      </div>

      {/* Main Image */}
      <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden">
        {imageSrc ? (
          <img src={imageSrc} alt={product.name} className="size-full object-cover" />
        ) : (
          <div className="size-full flex items-center justify-center text-6xl">🌺</div>
        )}
      </div>

      <div className="p-4 space-y-5">
        {/* Title, Price & Stock badge */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 leading-snug">
              {product.name}
            </h1>
            <p className="text-2xl font-bold text-[#0d4a2d] mt-1">
              {formatTaka(Number(currentVariant.price || 0))}
            </p>
          </div>

          <span className="shrink-0 bg-[#0d4a2d] text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-xs">
            স্টক: {formatNumber(currentVariant.stock || 0)} পিস
          </span>
        </div>

        {/* Description / বিবরণ */}
        <div className="space-y-1">
          <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wide">বিবরণ</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            {product.description || product.note || "প্রিমিয়াম কটন বেডশিট, নরম ও আরামদায়ক। দীর্ঘস্থায়ী এবং উন্নতমানের ফেব্রিক্স।"}
          </p>
        </div>

        {/* সাইজসমূহ (Size Pills matching mockup: Queen, King, Double) */}
        {variants.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wide">সাইজসমূহ:</h3>
            <div className="flex flex-wrap gap-2">
              {variants.map((v: any, idx: number) => {
                const isSelected = selectedVariantIndex === idx;
                return (
                  <button
                    key={v.id || idx}
                    type="button"
                    onClick={() => setSelectedVariantIndex(idx)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                      isSelected
                        ? "bg-[#0d4a2d] text-white shadow-md scale-102"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {v.size_label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* স্টক ও মূল্য তথ্য বক্স (Table style as in mockup) */}
        <div className="bg-[#f6f9f7] rounded-2xl p-3.5 border border-emerald-950/10 space-y-2.5">
          <h3 className="text-xs font-bold text-slate-800">স্টক ও মূল্য তথ্য</h3>
          <div className="divide-y divide-slate-200/60 text-xs">
            {variants.length > 0 ? (
              variants.map((v: any) => (
                <div key={v.id} className="py-2 flex items-center justify-between">
                  <span className="font-semibold text-slate-700">{v.size_label}</span>
                  <span className="text-slate-500">{formatNumber(v.stock)} পিস</span>
                  <span className="font-bold text-[#0d4a2d]">{formatTaka(v.price)}</span>
                </div>
              ))
            ) : (
              <div className="py-2 flex items-center justify-between">
                <span className="font-semibold text-slate-700">স্ট্যান্ডার্ড</span>
                <span className="text-slate-500">{formatNumber(product.stock)} পিস</span>
                <span className="font-bold text-[#0d4a2d]">{formatTaka(product.price)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Action Button: Stock update (Admin) or Order now */}
        <div className="pt-2">
          {isAdmin ? (
            <Button
              className="w-full h-12 bg-[#0d4a2d] hover:bg-[#135f3b] text-white text-sm font-bold rounded-xl shadow-md gap-2"
              onClick={() => setEditDialogOpen(true)}
            >
              <Pencil className="size-4" />
              স্টক ও পণ্য আপডেট করুন
            </Button>
          ) : (
            <Button
              className="w-full h-12 bg-[#0d4a2d] hover:bg-[#135f3b] text-white text-sm font-bold rounded-xl shadow-md gap-2"
              onClick={() => setOrderDialogOpen(true)}
            >
              <ShoppingBag className="size-4" />
              অর্ডার এন্ট্রি করুন
            </Button>
          )}
        </div>
      </div>

      <OrderEntryDialog
        open={orderDialogOpen}
        onOpenChange={setOrderDialogOpen}
        preselectedProduct={product}
      />

      <ProductDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        product={product}
        onSaved={refetch}
      />
    </div>
  );
}

export default ProductDetailView;
