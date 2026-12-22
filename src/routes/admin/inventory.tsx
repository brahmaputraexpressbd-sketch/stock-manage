import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronLeft, ChevronRight, Pencil, Save, Search } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import {
  productsQueryKey,
  fetchProductsWithDetails,
  syncProductTotalStock,
  formatNumber,
  formatTaka,
} from "@/lib/products";

export const Route = createFileRoute("/admin/inventory")({
  component: AdminInventoryPage,
});

const PAGE_SIZE = 30;

function AdminInventoryPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [activeTab, setActiveTab] = useState<"all" | "low" | "out">("all");
  const [page, setPage] = useState(1);
  const [editingStocks, setEditingStocks] = useState<Record<string, number>>({});

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim().toLowerCase());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: products = [], isLoading } = useQuery({
    queryKey: productsQueryKey,
    queryFn: fetchProductsWithDetails,
  });

  const updateStockMutation = useMutation({
    mutationFn: async ({
      rowId,
      productId,
      stock,
      isVariant,
      stockField,
    }: {
      rowId: string;
      productId: string;
      stock: number;
      isVariant: boolean;
      stockField: "stock" | "stock_no_kol";
    }) => {
      const safeStock = Math.max(0, stock);
      if (isVariant) {
        const { error } = await (supabase as any)
          .from("product_variants")
          .update({ stock: safeStock })
          .eq("id", rowId);
        if (error) throw error;
        await syncProductTotalStock(productId);
      } else {
        const { error } = await (supabase as any)
          .from("products")
          .update({ [stockField]: safeStock })
          .eq("id", productId);
        if (error) throw error;
      }
    },
    onSuccess: (_, variables) => {
      toast.success("স্টক সফলভাবে আপডেট হয়েছে");
      setEditingStocks((prev) => {
        const next = { ...prev };
        delete next[variables.rowId];
        return next;
      });
      qc.invalidateQueries({ queryKey: productsQueryKey });
    },
    onError: () => toast.error("স্টক আপডেট করা সম্ভব হয়নি"),
  });

  const flattenedItems = useMemo(
    () =>
      [...products]
        .sort((a: any, b: any) => String(a.name ?? "").localeCompare(String(b.name ?? "")))
        .flatMap((p: any) => {
          if (p.variants && p.variants.length > 0) {
            return p.variants.map((v: any) => ({
              id: v.id,
              productId: p.id,
              name: `${p.name} (${v.size_label})`,
              category: p.category?.name || "সাধারণ",
              price: Number(v.price || 0),
              stock: Number(v.stock || 0),
              isVariant: true,
              stockField: "stock" as const,
            }));
          }
          const items = [
            {
              id: p.id,
              productId: p.id,
              name: p.name,
              category: p.category?.name || "সাধারণ",
              price: Number(p.price || 0),
              stock: Number(p.stock || 0),
              isVariant: false,
              stockField: "stock" as const,
            },
          ];
          if (p.price_no_kol != null) {
            items.push({
              id: `${p.id}_no_kol`,
              productId: p.id,
              name: `${p.name} (কোল ছাড়া)`,
              category: p.category?.name || "সাধারণ",
              price: Number(p.price_no_kol || 0),
              stock: Number(p.stock_no_kol || 0),
              isVariant: false,
              stockField: "stock_no_kol" as const,
            });
          }
          return items;
        }),
    [products],
  );

  const filteredItems = useMemo(() => {
    return flattenedItems.filter((item) => {
      const matchesSearch = !debouncedSearch || item.name.toLowerCase().includes(debouncedSearch);
      if (!matchesSearch) return false;
      if (activeTab === "low") return item.stock > 0 && item.stock <= 5;
      if (activeTab === "out") return item.stock <= 0;
      return true;
    });
  }, [flattenedItems, debouncedSearch, activeTab]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = useMemo(
    () => filteredItems.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredItems, safePage],
  );

  const lowCount = useMemo(
    () => flattenedItems.filter((i) => i.stock > 0 && i.stock <= 5).length,
    [flattenedItems],
  );
  const outCount = useMemo(
    () => flattenedItems.filter((i) => i.stock <= 0).length,
    [flattenedItems],
  );

  return (
    <div className="min-h-screen bg-[#F7F5EE] pb-10">
      {/* Dark Green Header Bar matching bottom-right card in mockup */}
      <div className="bg-[#0B462B] px-4 py-3.5 text-white shadow-sm">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/admin"
              className="flex size-8 items-center justify-center rounded-full hover:bg-white/15 transition"
              aria-label="ড্যাশবোর্ডে ফিরুন"
            >
              <ArrowLeft className="size-5 text-white" />
            </Link>
            <h1 className="font-display text-lg font-bold text-white">
              ইনভেন্টরি ম্যানেজমেন্ট
            </h1>
          </div>

          <div className="relative w-44 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="পণ্য খুঁজুন..."
              className="pl-9 h-9 rounded-full bg-white text-slate-800 text-xs border-none"
            />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-4xl space-y-4 p-4 md:p-6">
        {/* Filter Pill Tabs matching mockup: সব পণ্য | কম স্টক | সেল শেষ */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="স্টক ফিল্টার">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "all"}
            onClick={() => {
              setActiveTab("all");
              setPage(1);
            }}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
              activeTab === "all"
                ? "bg-[#0B462B] text-white shadow-xs"
                : "bg-white text-slate-700 border border-[#E5E1D5] hover:border-[#0B462B]/40"
            }`}
          >
            সব পণ্য ({formatNumber(flattenedItems.length)})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "low"}
            onClick={() => {
              setActiveTab("low");
              setPage(1);
            }}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
              activeTab === "low"
                ? "bg-amber-600 text-white shadow-xs"
                : "bg-white text-amber-700 border border-[#E5E1D5] hover:border-amber-400"
            }`}
          >
            কম স্টক ({formatNumber(lowCount)})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "out"}
            onClick={() => {
              setActiveTab("out");
              setPage(1);
            }}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
              activeTab === "out"
                ? "bg-[#DC2626] text-white shadow-xs"
                : "bg-white text-[#DC2626] border border-[#E5E1D5] hover:border-rose-400"
            }`}
          >
            সেল শেষ ({formatNumber(outCount)})
          </button>
        </div>

        {/* Table matching bottom-right mockup card: পণ্য | স্টক | দাম | অ্যাকশন */}
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <Card className="rounded-2xl border-[#E5E1D5] bg-white p-8 text-center text-sm text-slate-500">
            কোনো পণ্য পাওয়া যায়নি
          </Card>
        ) : (
          <Card className="overflow-hidden rounded-2xl border-[#E5E1D5] bg-white shadow-card">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-[#E5E1D5] bg-[#F7F5EE]/70 text-slate-600">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-bold">
                      পণ্য
                    </th>
                    <th scope="col" className="px-3 py-3 text-center font-bold">
                      স্টক
                    </th>
                    <th scope="col" className="px-3 py-3 text-right font-bold">
                      দাম
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-bold">
                      অ্যাকশন
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E1D5]/70">
                  {paginatedItems.map((item) => {
                    const isEditing = editingStocks[item.id] !== undefined;
                    const currentVal = isEditing ? editingStocks[item.id] : item.stock;
                    const isLow = item.stock > 0 && item.stock <= 5;
                    const isOut = item.stock <= 0;

                    return (
                      <tr key={item.id} className="hover:bg-[#F7F5EE]/40 transition-colors">
                        <td className="px-4 py-3">
                          <Link
                            to="/products/$id"
                            params={{ id: item.productId }}
                            className="font-semibold text-slate-900 hover:text-[#0B462B] line-clamp-1"
                          >
                            {item.name}
                          </Link>
                          <span className="text-[11px] text-slate-500">{item.category}</span>
                        </td>

                        <td className="px-3 py-3 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <Input
                              type="number"
                              min={0}
                              aria-label={`${item.name} স্টক`}
                              className={`w-16 h-8 text-center font-bold tabular-nums rounded-lg ${
                                isOut
                                  ? "border-rose-300 text-[#DC2626] bg-rose-50/50"
                                  : isLow
                                    ? "border-amber-300 text-amber-700 bg-amber-50/50"
                                    : "border-[#E5E1D5]"
                              }`}
                              value={currentVal}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10) || 0;
                                setEditingStocks((prev) => ({ ...prev, [item.id]: val }));
                              }}
                            />
                          </div>
                        </td>

                        <td className="px-3 py-3 text-right font-bold text-[#0B462B] tabular-nums whitespace-nowrap">
                          {formatTaka(item.price)}
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {isEditing ? (
                              <Button
                                size="sm"
                                className="h-8 px-2.5 bg-[#0B462B] hover:bg-[#135D3A] text-white text-xs rounded-lg"
                                disabled={updateStockMutation.isPending}
                                onClick={() => {
                                  updateStockMutation.mutate({
                                    rowId: item.id,
                                    productId: item.productId,
                                    stock: currentVal,
                                    isVariant: item.isVariant,
                                    stockField: item.stockField,
                                  });
                                }}
                              >
                                <Save className="size-3.5 mr-1" />
                                সেভ
                              </Button>
                            ) : (
                              <Button
                                asChild
                                variant="ghost"
                                size="icon"
                                className="size-8 rounded-lg text-slate-600 hover:text-[#0B462B] hover:bg-emerald-50"
                                aria-label={`${item.name} এডিট`}
                              >
                                <Link to="/products/$id" params={{ id: item.productId }}>
                                  <Pencil className="size-4" />
                                </Link>
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {!isLoading && totalPages > 1 && (
          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="bg-white"
              disabled={safePage <= 1}
              onClick={() => {
                setPage((p) => Math.max(1, p - 1));
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              <ChevronLeft className="size-4 mr-1" />
              আগের পাতা
            </Button>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              পৃষ্ঠা {formatNumber(safePage)} / {formatNumber(totalPages)}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="bg-white"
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
    </div>
  );
}
export default AdminInventoryPage;
