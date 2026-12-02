import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Pencil, Save, Search } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { productsQueryKey, formatNumber, formatTaka } from "@/lib/products";

export const Route = createFileRoute("/admin/inventory")({
  component: AdminInventoryPage,
});

function AdminInventoryPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<"all" | "low" | "out">("all");
  const [editingStocks, setEditingStocks] = useState<Record<string, number>>({});

  const { data: products = [], isLoading } = useQuery({
    queryKey: productsQueryKey,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("products")
        .select(
          `
          *,
          category:category_id(name),
          variants:product_variants(*)
        `,
        )
        .order("name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const updateStockMutation = useMutation({
    mutationFn: async ({
      id,
      stock,
      isVariant,
    }: {
      id: string;
      stock: number;
      isVariant: boolean;
    }) => {
      const table = isVariant ? "product_variants" : "products";
      const { error } = await (supabase as any)
        .from(table)
        .update({ stock: Math.max(0, stock) })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      toast.success("স্টক সফলভাবে আপডেট হয়েছে");
      setEditingStocks((prev) => {
        const next = { ...prev };
        delete next[variables.id];
        return next;
      });
      qc.invalidateQueries({ queryKey: productsQueryKey });
    },
    onError: () => toast.error("স্টক আপডেট করা সম্ভব হয়নি"),
  });

  // Calculate items with variants flattened
  const flattenedItems = products.flatMap((p: any) => {
    if (p.variants && p.variants.length > 0) {
      return p.variants.map((v: any) => ({
        id: v.id,
        productId: p.id,
        name: `${p.name} (${v.size_label})`,
        category: p.category?.name || "সাধারণ",
        price: Number(v.price || 0),
        stock: Number(v.stock || 0),
        isVariant: true,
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
      });
    }
    return items;
  });

  const filteredItems = flattenedItems.filter((item) => {
    const matchesSearch = item.name.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (activeTab === "low") return item.stock > 0 && item.stock <= 5;
    if (activeTab === "out") return item.stock <= 0;
    return true;
  });

  const lowCount = flattenedItems.filter((i) => i.stock > 0 && i.stock <= 5).length;
  const outCount = flattenedItems.filter((i) => i.stock <= 0).length;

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
            onClick={() => setActiveTab("all")}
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
            onClick={() => setActiveTab("low")}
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
            onClick={() => setActiveTab("out")}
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
                  {filteredItems.map((item) => {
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
                                    id: item.id,
                                    stock: currentVal,
                                    isVariant: item.isVariant,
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
      </div>
    </div>
  );
}
export default AdminInventoryPage;
