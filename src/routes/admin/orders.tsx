import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, User, MapPin, Calendar, RotateCcw, Trash2, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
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
import { ordersQueryKey } from "@/lib/types";
import { formatTaka, formatNumber, productsQueryKey } from "@/lib/products";

export const Route = createFileRoute("/admin/orders")({
  component: AdminOrdersPage,
});

const PAGE_SIZE = 15;

function AdminOrdersPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [returningOrder, setReturningOrder] = useState<any | null>(null);
  const [deletingOrder, setDeletingOrder] = useState<any | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: orderResult, isLoading } = useQuery({
    queryKey: [...ordersQueryKey, "admin-paginated", page, debouncedSearch],
    queryFn: async () => {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const q = debouncedSearch;

      let query = (supabase as any)
        .from("orders")
        .select(
          `
          *,
          employees:employee_id(name, employee_id),
          items:order_items(
            id, product_id, variant_id, quantity, unit_price,
            product:product_id(name),
            variant:variant_id(size_label)
          )
        `,
          { count: "exact" },
        )
        .order("created_at", { ascending: false })
        .range(from, to);

      if (q) {
        query = query.or(`customer_name.ilike.%${q}%,phone.ilike.%${q}%`);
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

  const restoreStockAndCancelOrder = async (order: any, markAsReturned: boolean) => {
    // 1. Mark order as cancelled (and tag [RETURNED] in notes when returned)
    const nextNotes = markAsReturned
      ? order.notes?.includes("[RETURNED]")
        ? order.notes
        : order.notes
          ? `[RETURNED] ${order.notes}`
          : "[RETURNED]"
      : order.notes;

    // Atomically transition only if order is still "completed" so stock cannot be double-restored
    const { data: updatedOrder, error: orderErr } = await (supabase as any)
      .from("orders")
      .update({ status: "cancelled", notes: nextNotes })
      .eq("id", order.id)
      .eq("status", "completed")
      .select("id")
      .maybeSingle();
    if (orderErr) throw orderErr;
    if (!updatedOrder) {
      throw new Error("এই অর্ডারটি ইতিমধ্যেই বাতিল বা রিটার্ন করা হয়েছে");
    }

    // 2. Restore stock back to product_variants or products, and keep products.stock synced
    if (order.items && order.items.length > 0) {
      for (const item of order.items) {
        if (item.variant_id) {
          const { data: vData } = await (supabase as any)
            .from("product_variants")
            .select("stock")
            .eq("id", item.variant_id)
            .single();
          if (vData) {
            const { error: varErr } = await (supabase as any)
              .from("product_variants")
              .update({ stock: Number(vData.stock || 0) + Number(item.quantity || 0) })
              .eq("id", item.variant_id);
            if (varErr) throw varErr;
          }
          if (item.product_id) {
            const { data: allVars } = await (supabase as any)
              .from("product_variants")
              .select("stock")
              .eq("product_id", item.product_id);
            if (allVars && allVars.length > 0) {
              const totalVarStock = allVars.reduce(
                (sum: number, v: any) => sum + Number(v.stock || 0),
                0,
              );
              await (supabase as any)
                .from("products")
                .update({ stock: totalVarStock })
                .eq("id", item.product_id);
            }
          }
        } else if (item.product_id) {
          const { data: pData } = await (supabase as any)
            .from("products")
            .select("stock")
            .eq("id", item.product_id)
            .single();
          if (pData) {
            const { error: prodErr } = await (supabase as any)
              .from("products")
              .update({ stock: Number(pData.stock || 0) + Number(item.quantity || 0) })
              .eq("id", item.product_id);
            if (prodErr) throw prodErr;
          }
        }
      }
    }
  };

  const returnOrderMutation = useMutation({
    mutationFn: (order: any) => restoreStockAndCancelOrder(order, true),
    onSuccess: () => {
      toast.success("অর্ডার রিটার্ন করা হয়েছে এবং স্টক পুনরায় যোগ হয়েছে");
      qc.invalidateQueries({ queryKey: ordersQueryKey });
      qc.invalidateQueries({ queryKey: productsQueryKey });
      setReturningOrder(null);
    },
    onError: (err: any) => toast.error(err?.message || "অর্ডার রিটার্ন করা যায়নি"),
  });

  const deleteOrderMutation = useMutation({
    mutationFn: async (order: any) => {
      if (order.status === "completed") {
        // Move completed order to cancelled ("বাতিল অর্ডার") and restore stock
        await restoreStockAndCancelOrder(order, false);
        return "cancelled" as const;
      }

      // Already cancelled: permanently delete from database
      const { error: itemsErr } = await (supabase as any)
        .from("order_items")
        .delete()
        .eq("order_id", order.id);
      if (itemsErr) throw itemsErr;

      const { error: orderErr } = await (supabase as any)
        .from("orders")
        .delete()
        .eq("id", order.id);
      if (orderErr) throw orderErr;
      return "deleted" as const;
    },
    onSuccess: (action) => {
      if (action === "cancelled") {
        toast.success("অর্ডারটি বাতিল অর্ডারে পাঠানো হয়েছে এবং স্টক ফেরত এসেছে");
      } else {
        toast.success("অর্ডারটি স্থায়ীভাবে মুছে ফেলা হয়েছে");
      }
      qc.invalidateQueries({ queryKey: ordersQueryKey });
      qc.invalidateQueries({ queryKey: productsQueryKey });
      setDeletingOrder(null);
    },
    onError: (err: any) => toast.error(err?.message || "অর্ডারটি মোছা যায়নি"),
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
            placeholder="নাম বা মোবাইল নম্বর দিয়ে খুঁজুন..."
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
                  <Badge
                    variant={
                      order.status === "completed"
                        ? "default"
                        : order.notes?.includes("[RETURNED]")
                          ? "secondary"
                          : "destructive"
                    }
                    className={
                      order.status === "cancelled" && order.notes?.includes("[RETURNED]")
                        ? "bg-amber-100 text-amber-800 hover:bg-amber-100"
                        : undefined
                    }
                  >
                    {order.status === "completed"
                      ? "সম্পন্ন"
                      : order.notes?.includes("[RETURNED]")
                        ? "রিটার্নকৃত"
                        : "বাতিলকৃত"}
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

              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
                <span className="text-sm font-semibold">
                  সর্বমোট: <span className="text-primary font-bold">{formatTaka(Number(order.total_amount || 0))}</span>
                </span>

                <div className="flex items-center gap-2">
                  {order.status === "completed" && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-amber-700 border-amber-300 hover:bg-amber-50"
                      disabled={returnOrderMutation.isPending || deleteOrderMutation.isPending}
                      onClick={() => setReturningOrder(order)}
                    >
                      <RotateCcw className="size-3.5 mr-1" />
                      রিটার্ন করুন
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-destructive border-rose-200 hover:bg-destructive/10"
                    disabled={returnOrderMutation.isPending || deleteOrderMutation.isPending}
                    onClick={() => setDeletingOrder(order)}
                  >
                    <Trash2 className="size-3.5 mr-1" />
                    ডিলিট করুন
                  </Button>
                </div>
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

      {/* Return Order Confirmation */}
      <AlertDialog open={!!returningOrder} onOpenChange={(o) => !o && setReturningOrder(null)}>
        <AlertDialogContent className="rounded-2xl max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle>অর্ডার রিটার্ন করবেন?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{returningOrder?.customer_name}{returningOrder?.phone ? ` (${returningOrder.phone})` : ""}&rdquo;
              রিটার্ন করলে অর্ডারটি বাতিল হিসেবে কেটে যাবে এবং পণ্যের স্টক পুনরায় বেড়ে যাবে।
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={returnOrderMutation.isPending}>না</AlertDialogCancel>
            <AlertDialogAction
              disabled={returnOrderMutation.isPending}
              className="bg-amber-600 text-white hover:bg-amber-700"
              onClick={(e) => {
                e.preventDefault();
                if (returningOrder) returnOrderMutation.mutate(returningOrder);
              }}
            >
              {returnOrderMutation.isPending && <Loader2 className="animate-spin size-4 mr-1" />}
              হ্যাঁ, রিটার্ন করুন
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Order Confirmation */}
      <AlertDialog open={!!deletingOrder} onOpenChange={(o) => !o && setDeletingOrder(null)}>
        <AlertDialogContent className="rounded-2xl max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deletingOrder?.status === "completed"
                ? "অর্ডার বাতিল ও ডিলিট করবেন?"
                : "অর্ডার স্থায়ীভাবে মুছবেন?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deletingOrder?.status === "completed" ? (
                <>
                  &ldquo;{deletingOrder?.customer_name}{deletingOrder?.phone ? ` (${deletingOrder.phone})` : ""}&rdquo;
                  ডিলিট করলে এটি বাতিল অর্ডারে চলে যাবে, মোট অর্ডার থেকে বাদ যাবে এবং পণ্যের স্টক পুনরায় যোগ হবে।
                </>
              ) : (
                <>
                  &ldquo;{deletingOrder?.customer_name}{deletingOrder?.phone ? ` (${deletingOrder.phone})` : ""}&rdquo;
                  ডাটাবেস থেকে স্থায়ীভাবে মুছে যাবে।
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteOrderMutation.isPending}>না</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteOrderMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                if (deletingOrder) deleteOrderMutation.mutate(deletingOrder);
              }}
            >
              {deleteOrderMutation.isPending && <Loader2 className="animate-spin size-4 mr-1" />}
              হ্যাঁ, ডিলিট করুন
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
