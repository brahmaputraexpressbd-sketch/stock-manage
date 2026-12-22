import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Plus,
  ShoppingCart,
  Users,
  ArrowRight,
  UserCheck,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { BusinessOverviewCard } from "@/components/BusinessOverviewCard";
import { supabase } from "@/integrations/supabase/client";
import { productsQueryKey, fetchProductsWithDetails, formatNumber, formatTaka } from "@/lib/products";
import { totalStock, needsRestock } from "@/lib/catalog";
import { ordersQueryKey, employeesQueryKey } from "@/lib/types";

export const Route = createFileRoute("/admin/")({
  component: AdminDashboard,
});

function AdminDashboard() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: products = [], isLoading: loadingProducts } = useQuery({
    queryKey: productsQueryKey,
    queryFn: fetchProductsWithDetails,
  });

  const { data: orders = [], isLoading: loadingOrders } = useQuery({
    queryKey: [...ordersQueryKey, "admin-overview"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("orders")
        .select("*, employees:employee_id(name, employee_id), items:order_items(quantity)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: employees = [] } = useQuery({
    queryKey: employeesQueryKey,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("employees")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    refetchInterval: 15000,
  });

  const employeeStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "approved" | "rejected" }) => {
      const { error } = await (supabase as any)
        .from("employees")
        .update({ status })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, { status }) => {
      toast.success(status === "approved" ? "এমপ্লয়ী অ্যাপ্রুভ হয়েছে!" : "রিকোয়েস্ট রিজেক্ট হয়েছে");
      qc.invalidateQueries({ queryKey: employeesQueryKey });
    },
    onError: () => toast.error("আপডেট করা যায়নি"),
  });

  const lowStockProducts = products.filter(needsRestock);
  const pendingEmployees = employees.filter((e: any) => e.status === "pending");

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">ড্যাশবোর্ড</h1>
          <p className="text-sm text-muted-foreground">Brahmaputra Lifestyle — সার্বিক তথ্য</p>
        </div>
        <div className="flex gap-2">
          <Button asChild size="sm">
            <Link to="/admin/products">
              <Plus className="size-4" /> নতুন পণ্য
            </Link>
          </Button>
        </div>
      </div>

      {/* Business Overview with Date Range */}
      <BusinessOverviewCard
        products={products}
        orders={orders}
        onOpenProducts={() => navigate({ to: "/admin/products" })}
        onOpenOrders={() => navigate({ to: "/admin/orders" })}
        onOpenLowStock={() => navigate({ to: "/admin/inventory" })}
        defaultPreset="today"
      />

      {/* Pending employees alert with inline approve/reject */}
      {pendingEmployees.length > 0 && (
        <Card className="border-amber-300/70 bg-amber-50/70 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="size-5 text-amber-700" />
              <span className="text-sm font-bold text-amber-950">
                {formatNumber(pendingEmployees.length)}টি এমপ্লয়ী জয়েন রিকোয়েস্ট পেন্ডিং আছে
              </span>
            </div>
            <Button asChild variant="outline" size="sm" className="bg-white h-8 text-xs">
              <Link to="/admin/employees">
                সব দেখুন <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>

          <div className="space-y-2">
            {pendingEmployees.map((emp: any) => (
              <div
                key={emp.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">{emp.name}</p>
                  <p className="text-xs text-slate-500">
                    কোড: <span className="font-semibold text-slate-700">{emp.employee_id}</span>
                    {emp.phone ? ` · ${emp.phone}` : ""}
                    {emp.created_at
                      ? ` · ${new Date(emp.created_at).toLocaleString("bn-BD")}`
                      : ""}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    disabled={employeeStatusMutation.isPending}
                    onClick={() =>
                      employeeStatusMutation.mutate({ id: emp.id, status: "approved" })
                    }
                    className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1"
                  >
                    <UserCheck className="size-3.5" />
                    অ্যাপ্রুভ
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={employeeStatusMutation.isPending}
                    onClick={() =>
                      employeeStatusMutation.mutate({ id: emp.id, status: "rejected" })
                    }
                    className="h-8 border-rose-200 text-rose-600 hover:bg-rose-50 text-xs gap-1"
                  >
                    <UserX className="size-3.5" />
                    রিজেক্ট
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {/* Low stock alerts */}
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold flex items-center gap-2">
              <AlertTriangle className="size-4 text-destructive" />
              কম স্টক সতর্কতা
            </h2>
            <Button asChild variant="ghost" size="sm">
              <Link to="/admin/inventory">সব দেখুন</Link>
            </Button>
          </div>
          {loadingProducts ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-8 w-full rounded" />
              ))}
            </div>
          ) : lowStockProducts.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              সব পণ্যে পর্যাপ্ত স্টক আছে ✅
            </p>
          ) : (
            <div className="space-y-1.5 max-h-60 overflow-y-auto">
              {lowStockProducts.slice(0, 10).map((p: any) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2 text-sm"
                >
                  <span className="truncate font-medium">{p.name}</span>
                  <Badge variant="destructive" className="shrink-0">
                    {formatNumber(totalStock(p))} পিস
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Recent orders */}
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold flex items-center gap-2">
              <ShoppingCart className="size-4 text-primary" />
              সাম্প্রতিক অর্ডার
            </h2>
            <Button asChild variant="ghost" size="sm">
              <Link to="/admin/orders">সব দেখুন</Link>
            </Button>
          </div>
          {loadingOrders ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-8 w-full rounded" />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              এখনো কোনো অর্ডার নেই
            </p>
          ) : (
            <div className="space-y-1.5 max-h-60 overflow-y-auto">
              {orders.slice(0, 8).map((o: any) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{o.customer_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {o.employees?.name ?? "—"} · {o.order_number}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold text-primary">
                    {formatTaka(Number(o.total_amount || 0))}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
