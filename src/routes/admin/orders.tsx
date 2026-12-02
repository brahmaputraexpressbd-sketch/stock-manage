import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, User, MapPin, Calendar, Ban, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { ordersQueryKey, type Order } from "@/lib/types";
import { formatTaka, formatNumber } from "@/lib/products";

export const Route = createFileRoute("/admin/orders")({
  component: AdminOrdersPage,
});

const PAGE_SIZE = 15;

function AdminOrdersPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const { data: orderResult, isLoading } = useQuery({
    queryKey: [...ordersQueryKey, "admin-paginated", page, search.trim()],
    queryFn: async () => {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const q = search.trim();

      let query = (supabase as any)
        .from("orders")
        .select(
          `
          *,
          employees:employee_id(name, employee_id),
          items:order_items(
            id, quantity, unit_price,
            product:product_id(name),
            variant:variant_id(size_label)
          )
        `,
          { count: "exact" },
        )
        .order("created_at", { ascending: false })
        .range(from, to);

      if (q) {
        query = query.or(`customer_name.ilike.%${q}%,order_number.ilike.%${q}%`);
      }

      const { data, error, count } = await query;
      if (error) throw error;
      return {
        rows: (data ?? []) as any[],
        totalCount: count ?? 0,
      };
    },
  });

  const orders = orderResult?.rows ?? [];
  const totalCount = orderResult?.totalCount ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const cancelOrderMutation = useMutation({
    mutationFn: async (order: any) => {
      // 1. Update order status
      const { error: orderErr } = await (supabase as any)
        .from("orders")
        .update({ status: "cancelled" })
        .eq("id", order.id);
      if (orderErr) throw orderErr;

      // 2. Return stock back to product_variants or product
      if (order.items && order.items.length > 0) {
        for (const item of order.items) {
          if (item.variant_id) {
            // Fetch current stock
            const { data: vData } = await (supabase as any)
              .from("product_variants")
              .select("stock")
              .eq("id", item.variant_id)
              .single();
            if (vData) {
              await (supabase as any)
                .from("product_variants")
                .update({ stock: vData.stock + item.quantity })
                .eq("id", item.variant_id);
            }
          }
        }
      }
    },
    onSuccess: () => {
      toast.success("অর্ডার বাতিল করা হয়েছে এবং স্টক পুনরায় যোগ করা হয়েছে");
      qc.invalidateQueries({ queryKey: ordersQueryKey });
    },
    onError: () => toast.error("অর্ডার বাতিল করা যায়নি"),
  });

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">অর্ডার ম্যানেজমেন্ট</h1>
          <p className="text-sm text-muted-foreground">
            মোট অর্ডার: {formatNumber(totalCount)} টি
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="কাস্টমার / অর্ডার নং খুঁজুন..."
            className="pl-9 h-10"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 w-full rounded-2xl" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          কোনো অর্ডার পাওয়া যায়নি
        </Card>
      ) : (
        <div className="space-y-3">
          {orders.map((order: any) => (
            <Card key={order.id} className="p-4 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                    {order.order_number || "অর্ডার"}
                  </span>
                  <Badge variant={order.status === "completed" ? "default" : "destructive"}>
                    {order.status === "completed" ? "সম্পন্ন" : "বাতিলকৃত"}
                  </Badge>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Calendar className="size-3.5" />
                  <span>{new Date(order.created_at).toLocaleString("bn-BD")}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="font-semibold text-foreground flex items-center gap-1.5">
                    <User className="size-4 text-primary" />
                    {order.customer_name}
                  </p>
                  {(order.village || order.thana || order.district) && (
                    <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                      <MapPin className="size-3.5 text-muted-foreground" />
                      {[order.village, order.thana, order.district].filter(Boolean).join(", ")}
                    </p>
                  )}
                  {order.phone && (
                    <p className="text-xs text-muted-foreground mt-0.5">
                      📞 {order.phone}
                    </p>
                  )}
                </div>

                <div className="md:text-right">
                  <p className="text-xs text-muted-foreground">অর্ডার গ্রহণকারী এমপ্লয়ী:</p>
                  <p className="font-medium text-foreground">
                    👤 {order.employees?.name || "অজানা"} ({order.employees?.employee_id || "N/A"})
                  </p>
                </div>
              </div>

              {/* Order items details */}
              {order.items && order.items.length > 0 && (
                <div className="bg-muted/40 rounded-xl p-2.5 text-xs space-y-1.5">
                  <p className="font-semibold text-muted-foreground">অর্ডারের পণ্যসমূহ:</p>
                  {order.items.map((it: any) => (
                    <div key={it.id} className="flex justify-between items-center text-foreground">
                      <span>
                        • {it.product?.name || "পণ্য"} {it.variant?.size_label ? `(${it.variant.size_label})` : ""}
                      </span>
                      <span className="font-medium">
                        {formatNumber(it.quantity)} পিস × {formatTaka(it.unit_price)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between border-t pt-2">
                <span className="text-sm font-semibold">
                  সর্বমোট: <span className="text-primary font-bold">{formatTaka(Number(order.total_amount || 0))}</span>
                </span>

                {order.status === "completed" && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-destructive hover:bg-destructive/10"
                    disabled={cancelOrderMutation.isPending}
                    onClick={() => {
                      if (confirm("আপনি কি নিশ্চিত এই অর্ডারটি বাতিল করতে চান? পণ্যের স্টক ফেরত যাবে।")) {
                        cancelOrderMutation.mutate(order);
                      }
                    }}
                  >
                    <Ban className="size-3.5 mr-1" />
                    অর্ডার বাতিল করুন
                  </Button>
                )}
              </div>
            </Card>
          ))}

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                <ChevronLeft className="size-4 mr-1" />
                আগের পাতা
              </Button>
              <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                পৃষ্ঠা {formatNumber(page)} / {formatNumber(totalPages)}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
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
    </div>
  );
}
