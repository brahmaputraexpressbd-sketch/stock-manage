import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Package,
  ShoppingCart,
  AlertTriangle,
  TrendingUp,
  Plus,
  Users,
  ArrowRight,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { productsQueryKey, fetchProducts, formatNumber, formatTaka } from "@/lib/products";
import { totalStock, needsRestock } from "@/lib/catalog";
import { ordersQueryKey, employeesQueryKey } from "@/lib/types";

export const Route = createFileRoute("/admin/")({
  component: AdminDashboard,
});

function AdminDashboard() {
  const { data: products = [], isLoading: loadingProducts } = useQuery({
    queryKey: productsQueryKey,
    queryFn: fetchProducts,
  });

  const { data: orders = [], isLoading: loadingOrders } = useQuery({
    queryKey: ordersQueryKey,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("orders")
        .select("*, employees:employee_id(name, employee_id)")
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: employees = [] } = useQuery({
    queryKey: employeesQueryKey,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("employees").select("*");
      if (error) throw error;
      return data ?? [];
    },
  });

  const today = new Date().toISOString().slice(0, 10);
  const todayOrders = orders.filter(
    (o: any) => o.created_at?.slice(0, 10) === today,
  );
  const lowStockProducts = products.filter(needsRestock);
  const pendingEmployees = employees.filter((e: any) => e.status === "pending");
  const totalValue = products.reduce(
    (sum: number, p: any) => sum + totalStock(p) * Number(p.price || 0),
    0,
  );

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">ড্যাশবোর্ড</h1>
          <p className="text-sm text-muted-foreground">ব্রহ্মপুত্র Express — সার্বিক তথ্য</p>
        </div>
        <div className="flex gap-2">
          <Button asChild size="sm">
            <Link to="/admin/products">
              <Plus className="size-4" /> নতুন পণ্য
            </Link>
          </Button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          label="মোট পণ্য"
          value={formatNumber(products.length)}
          icon={Package}
          loading={loadingProducts}
          color="text-primary"
        />
        <StatCard
          label="আজকের অর্ডার"
          value={formatNumber(todayOrders.length)}
          icon={ShoppingCart}
          loading={loadingOrders}
          color="text-blue-600"
        />
        <StatCard
          label="কম স্টক"
          value={formatNumber(lowStockProducts.length)}
          icon={AlertTriangle}
          loading={loadingProducts}
          color={lowStockProducts.length > 0 ? "text-destructive" : "text-muted-foreground"}
        />
        <StatCard
          label="মোট স্টক মূল্য"
          value={formatTaka(totalValue)}
          icon={TrendingUp}
          loading={loadingProducts}
          color="text-emerald-600"
        />
      </div>

      {/* Pending employees alert */}
      {pendingEmployees.length > 0 && (
        <Card className="border-warning/50 bg-warning/10 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="size-5 text-warning-foreground" />
              <span className="text-sm font-medium text-warning-foreground">
                {pendingEmployees.length}টি এমপ্লয়ী রিকোয়েস্ট পেন্ডিং আছে
              </span>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link to="/admin/employees">
                দেখুন <ArrowRight className="size-3.5" />
              </Link>
            </Button>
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

function StatCard({
  label,
  value,
  icon: Icon,
  loading,
  color,
}: {
  label: string;
  value: string;
  icon: any;
  loading: boolean;
  color: string;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className={`size-4 ${color}`} />
        {label}
      </div>
      {loading ? (
        <Skeleton className="mt-2 h-7 w-20 rounded" />
      ) : (
        <p className={`mt-1 text-2xl font-bold tabular-nums ${color}`}>{value}</p>
      )}
    </Card>
  );
}
