import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, Warehouse, AlertTriangle, Check, Save } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
        .select(`
          *,
          category:category_id(name),
          variants:product_variants(*)
        `)
        .order("name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const updateStockMutation = useMutation({
    mutationFn: async ({ id, stock, isVariant }: { id: string; stock: number; isVariant: boolean }) => {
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
    // Fallback to legacy kol / no_kol if no dynamic variants
    const items = [
      {
        id: p.id,
        productId: p.id,
        name: `${p.name} (কোল সহ)`,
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

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold flex items-center gap-2">
            <Warehouse className="size-6 text-primary" />
            ইনভেন্টরি ও স্টক নিয়ন্ত্রণ
          </h1>
          <p className="text-sm text-muted-foreground">
            সরাসরি পণ্যের স্টক পরিবর্তন ও আপডেট করুন
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="পণ্য বা সাইজ খুঁজুন..."
            className="pl-9 h-10"
          />
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)}>
        <TabsList>
          <TabsTrigger value="all">সব পণ্য ({flattenedItems.length})</TabsTrigger>
          <TabsTrigger value="low" className="text-warning-foreground">
            কম স্টক ({flattenedItems.filter((i) => i.stock > 0 && i.stock <= 5).length})
          </TabsTrigger>
          <TabsTrigger value="out" className="text-destructive">
            স্টক শেষ ({flattenedItems.filter((i) => i.stock <= 0).length})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          কোনো পণ্য পাওয়া যায়নি
        </Card>
      ) : (
        <div className="space-y-2">
          {filteredItems.map((item) => {
            const isEditing = editingStocks[item.id] !== undefined;
            const currentVal = isEditing ? editingStocks[item.id] : item.stock;
            const isLow = item.stock > 0 && item.stock <= 5;
            const isOut = item.stock <= 0;

            return (
              <Card key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-foreground truncate">{item.name}</p>
                    <Badge variant="outline" className="text-[10px] shrink-0">
                      {item.category}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    মূল্য: {formatTaka(item.price)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isOut ? (
                    <Badge variant="destructive">স্টক নেই</Badge>
                  ) : isLow ? (
                    <Badge className="bg-amber-100 text-amber-800 border-amber-300">কম আছে</Badge>
                  ) : (
                    <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300">পর্যাপ্ত</Badge>
                  )}

                  <div className="flex items-center gap-1.5">
                    <Input
                      type="number"
                      min={0}
                      className="w-20 h-9 text-center font-bold tabular-nums"
                      value={currentVal}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 0;
                        setEditingStocks((prev) => ({ ...prev, [item.id]: val }));
                      }}
                    />
                    <span className="text-xs text-muted-foreground mr-1">পিস</span>

                    {isEditing && (
                      <Button
                        size="sm"
                        className="h-9 px-3"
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
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
