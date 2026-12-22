import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download, Heart, Loader2, Package, Pencil, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { OrderEntryDialog } from "@/components/orders/OrderEntryDialog";
import { ProductDialog } from "@/components/products/ProductDialog";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchProduct,
  formatNumber,
  formatTaka,
  productQueryKey,
  resolveProductImages,
} from "@/lib/products";
import { useAuthSession } from "@/lib/auth-session";
import { useFavorites } from "@/lib/favorites";

export const Route = createFileRoute("/products/$id")({
  head: () => ({
    meta: [
      { title: "পণ্যের বিবরণ — Brahmaputra Lifestyle" },
      { name: "description", content: "পণ্যের বিস্তারিত তথ্য, সাইজ ও স্টক বিবরণ।" },
    ],
  }),
  component: ProductDetailView,
});

function ProductDetailView() {
  const { id } = Route.useParams();
  const { isAdmin } = useAuthSession();

  const [selectedVariantIndex, setSelectedVariantIndex] = useState(0);
  const { isFavorite, toggleFavorite } = useFavorites();
  const liked = isFavorite(id);
  const [downloadingImage, setDownloadingImage] = useState(false);
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);

  const { data: product, isLoading, isError, refetch } = useQuery({
    queryKey: productQueryKey(id),
    queryFn: async () => {
      const [prodRes, varRes] = await Promise.all([
        (supabase as any).from("products").select("*").eq("id", id).maybeSingle(),
        (supabase as any).from("product_variants").select("*").eq("product_id", id),
      ]);
      if (prodRes.error) return fetchProduct(id);
      if (!prodRes.data) return null;
      const enriched = {
        ...prodRes.data,
        variants: varRes.data ?? [],
      };
      const [resolved] = await resolveProductImages([enriched]);
      return resolved;
    },
  });

  if (isLoading) {
    return (
      <div className="mx-auto min-h-screen max-w-md bg-[#F7F5EE] p-4 space-y-4">
        <Skeleton className="h-12 w-full rounded-2xl" />
        <Skeleton className="aspect-[4/3] w-full rounded-3xl" />
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
    );
  }

  if (isError || !product) {
    return (
      <div className="mx-auto min-h-screen max-w-md bg-[#F7F5EE] p-6 text-center space-y-4">
        <p className="text-slate-600">পণ্যটি পাওয়া যায়নি।</p>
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

  const imageSrc = product.imageSrc || product.thumbSrc || null;
  const currentStock = Number(currentVariant.stock || 0);

  const handleDownloadImage = async () => {
    if (!imageSrc || downloadingImage) return;
    setDownloadingImage(true);
    try {
      const res = await fetch(imageSrc);
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const ext = blob.type.split("/")[1]?.split(";")[0] || "jpg";
      const safeName = (product.name || "product").replace(/[^\u0980-\u09FFa-zA-Z0-9_-]+/g, "_");
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = `${safeName}.${ext}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);
      toast.success("ছবি ডাউনলোড হয়েছে");
    } catch {
      window.open(imageSrc, "_blank", "noopener,noreferrer");
    } finally {
      setDownloadingImage(false);
    }
  };

  return (
    <div className="mx-auto min-h-screen max-w-md bg-[#F7F5EE] pb-10 text-slate-800 shadow-2xl relative">
      {/* Dark Green Header Bar matching Phone 3 in Mockup */}
      <header
        className="sticky top-0 z-20 flex items-center justify-between bg-[#0B462B] px-4 py-3.5 text-white shadow-md"
        style={{ paddingTop: "max(0.875rem, env(safe-area-inset-top))" }}
      >
        <Link
          to="/"
          className="flex size-9 items-center justify-center rounded-full hover:bg-white/10 transition"
          aria-label="পিছনে যান"
        >
          <ArrowLeft className="size-5 text-white" />
        </Link>
        <h1 className="font-display font-bold text-lg text-white">পণ্যের বিবরণ</h1>
        <div className="size-9" aria-hidden="true" />
      </header>

      {/* Main Image with floating circular Heart button */}
      <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden">
        {imageSrc ? (
          <img src={imageSrc} alt={product.name} className="size-full object-cover" />
        ) : (
          <div className="size-full flex items-center justify-center text-slate-300">
            <Package className="size-16" />
          </div>
        )}
        <div className="absolute right-3 top-3 flex items-center gap-2">
          {imageSrc && (
            <button
              type="button"
              onClick={handleDownloadImage}
              disabled={downloadingImage}
              title="ছবি ডাউনলোড করুন"
              aria-label="ছবি ডাউনলোড করুন"
              className="flex size-9 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-md hover:scale-105 hover:text-[#0B462B] transition disabled:opacity-60"
            >
              {downloadingImage ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Download className="size-4" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const added = toggleFavorite(id);
              toast.success(added ? "প্রিয় তালিকায় যোগ হয়েছে" : "প্রিয় তালিকা থেকে সরানো হয়েছে");
            }}
            aria-label="পছন্দ করুন"
            className="flex size-9 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-md hover:scale-105 transition"
          >
            <Heart className={`size-5 ${liked ? "fill-rose-500 text-rose-500" : "text-slate-600"}`} />
          </button>
        </div>
      </div>

      {/* Product Info Body */}
      <div className="p-4 space-y-4">
        {/* Title, Price & Stock badge */}
        <div className="bg-white rounded-2xl p-4 border border-[#E7E3D8] shadow-card space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 leading-snug">
                {product.name}
                {variants.length > 0 && currentVariant.size_label
                  ? ` (${currentVariant.size_label})`
                  : ""}
              </h2>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatTaka(Number(currentVariant.price || 0))}
              </p>
            </div>

            <span
              className={`shrink-0 text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-xs tabular-nums ${
                currentStock <= 0
                  ? "bg-[#DC2626]"
                  : currentStock <= 5
                    ? "bg-amber-500"
                    : "bg-[#15803D]"
              }`}
            >
              স্টক: {formatNumber(currentStock)} পিস
            </span>
          </div>

          {/* Description / বিবরণ */}
          <div className="space-y-1 border-t border-slate-100 pt-3">
            <h3 className="text-xs font-bold text-slate-700">বিবরণ</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {product.description ||
                product.note ||
                "প্রিমিয়াম মানের পণ্য, নরম ও আরামদায়ক। দীর্ঘস্থায়ী এবং উন্নতমানের ফেব্রিক্স।"}
            </p>
          </div>

          {/* সাইজসমূহ (Size Pills matching Mockup: Queen, King, Double) */}
          {variants.length > 0 && (
            <div className="space-y-2 pt-1">
              <h3 className="text-xs font-bold text-slate-700">সাইজসমূহ:</h3>
              <div className="flex flex-wrap gap-2">
                {variants.map((v: any, idx: number) => {
                  const isSelected = selectedVariantIndex === idx;
                  return (
                    <button
                      key={v.id || idx}
                      type="button"
                      onClick={() => setSelectedVariantIndex(idx)}
                      className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                        isSelected
                          ? "bg-[#0B462B] text-white shadow-xs"
                          : "bg-[#F7F5EE] text-slate-700 border border-[#E7E3D8] hover:border-[#0B462B]/40"
                      }`}
                    >
                      {v.size_label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* স্টক ও মূল্য তথ্য বক্স */}
          <div className="bg-[#F7F5EE] rounded-2xl p-3.5 border border-[#E7E3D8] space-y-2">
            <h3 className="text-xs font-bold text-slate-800">স্টক ও মূল্য তথ্য</h3>
            <div className="divide-y divide-[#E7E3D8] text-xs">
              {variants.length > 0 ? (
                variants.map((v: any) => (
                  <div key={v.id} className="py-2 flex items-center justify-between">
                    <span className="font-semibold text-slate-700">{v.size_label}</span>
                    <span className="text-slate-600 tabular-nums">
                      {formatNumber(v.stock)} পিস
                    </span>
                    <span className="font-bold text-[#0B462B] tabular-nums">
                      {formatTaka(v.price)}
                    </span>
                  </div>
                ))
              ) : (
                <div className="py-2 flex items-center justify-between">
                  <span className="font-semibold text-slate-700">স্ট্যান্ডার্ড</span>
                  <span className="text-slate-600 tabular-nums">
                    {formatNumber(product.stock)} পিস
                  </span>
                  <span className="font-bold text-[#0B462B] tabular-nums">
                    {formatTaka(product.price)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Action Button: Stock update (Admin) or Order now */}
        <div>
          {isAdmin ? (
            <Button
              className="w-full h-12 bg-[#0B462B] hover:bg-[#135F3B] text-white text-sm font-bold rounded-xl shadow-md gap-2"
              onClick={() => setEditDialogOpen(true)}
            >
              <Pencil className="size-4" />
              স্টক আপডেট করুন
            </Button>
          ) : (
            <Button
              className="w-full h-12 bg-[#0B462B] hover:bg-[#135F3B] text-white text-sm font-bold rounded-xl shadow-md gap-2"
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
