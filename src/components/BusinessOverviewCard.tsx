import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  ShoppingBag,
  XCircle,
} from "lucide-react";
import { formatNumber, formatTaka } from "@/lib/products";
import { needsRestock, totalStock } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export type DatePreset =
  | "today"
  | "yesterday"
  | "7d"
  | "14d"
  | "30d"
  | "this_month"
  | "last_month"
  | "all"
  | "custom";

export type AnalyticsOrder = {
  id: string;
  total_amount: number | string | null;
  status?: string | null;
  notes?: string | null;
  created_at: string;
  items?: Array<{ quantity?: number | null }> | null;
};

type BusinessOverviewCardProps = {
  products: any[];
  orders: AnalyticsOrder[];
  onOpenProducts?: () => void;
  onOpenOrders?: () => void;
  onOpenLowStock?: () => void;
  defaultPreset?: DatePreset;
  collapsible?: boolean;
};

const PRESETS: { id: Exclude<DatePreset, "custom">; label: string }[] = [
  { id: "today", label: "আজ" },
  { id: "yesterday", label: "গতকাল" },
  { id: "7d", label: "গত ৭ দিন" },
  { id: "14d", label: "গত ১৪ দিন" },
  { id: "30d", label: "গত ৩০ দিন" },
  { id: "this_month", label: "এই মাস" },
  { id: "last_month", label: "গত মাস" },
  { id: "all", label: "পুরো লাইফটাইম" },
];

function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getPresetRange(preset: Exclude<DatePreset, "custom">): { from: string; to: string } {
  const now = new Date();
  const today = toLocalDateStr(now);

  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      const ys = toLocalDateStr(y);
      return { from: ys, to: ys };
    }
    case "7d": {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      return { from: toLocalDateStr(d), to: today };
    }
    case "14d": {
      const d = new Date(now);
      d.setDate(d.getDate() - 13);
      return { from: toLocalDateStr(d), to: today };
    }
    case "30d": {
      const d = new Date(now);
      d.setDate(d.getDate() - 29);
      return { from: toLocalDateStr(d), to: today };
    }
    case "this_month": {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: toLocalDateStr(start), to: today };
    }
    case "last_month": {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      return { from: toLocalDateStr(start), to: toLocalDateStr(end) };
    }
    case "all":
      return { from: "", to: today };
  }
}

function orderUnits(order: AnalyticsOrder): number {
  if (!order.items || order.items.length === 0) return 0;
  return order.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
}

export function BusinessOverviewCard({
  products,
  orders,
  onOpenProducts,
  onOpenOrders,
  onOpenLowStock,
  defaultPreset = "today",
  collapsible = false,
}: BusinessOverviewCardProps) {
  const [expanded, setExpanded] = useState(!collapsible);
  const [preset, setPreset] = useState<DatePreset>(defaultPreset);
  const initialRange = useMemo(
    () => getPresetRange(defaultPreset === "custom" ? "today" : defaultPreset),
    [defaultPreset],
  );
  const [fromDate, setFromDate] = useState<string>(initialRange.from);
  const [toDate, setToDate] = useState<string>(initialRange.to);

  const handleSelectPreset = (next: Exclude<DatePreset, "custom">) => {
    setPreset(next);
    const range = getPresetRange(next);
    setFromDate(range.from);
    setToDate(range.to);
  };

  const handleFromChange = (val: string) => {
    setPreset("custom");
    setFromDate(val);
  };

  const handleToChange = (val: string) => {
    setPreset("custom");
    setToDate(val);
  };

  // Filter orders by selected date range (comparing local YYYY-MM-DD)
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (!o.created_at) return false;
      const localDay = toLocalDateStr(new Date(o.created_at));
      if (fromDate && localDay < fromDate) return false;
      if (toDate && localDay > toDate) return false;
      return true;
    });
  }, [orders, fromDate, toDate]);

  const metrics = useMemo(() => {
    let completedOrders = 0;
    let completedRevenue = 0;
    let completedUnits = 0;
    let cancelledOrders = 0;
    let cancelledRevenue = 0;
    let returnedOrders = 0;
    let returnedRevenue = 0;

    for (const o of filteredOrders) {
      const units = orderUnits(o);
      const amount = Number(o.total_amount || 0);
      if (o.status === "cancelled") {
        if (o.notes?.includes("[RETURNED]")) {
          returnedOrders += 1;
          returnedRevenue += amount;
        } else {
          cancelledOrders += 1;
          cancelledRevenue += amount;
        }
      } else {
        completedOrders += 1;
        completedRevenue += amount;
        completedUnits += units;
      }
    }

    // Cancelled/deleted orders are excluded from active total orders
    const totalOrders = completedOrders;
    const totalUnits = completedUnits;
    const allAttemptedOrders = completedOrders + cancelledOrders + returnedOrders;

    let lifetimeCompletedOrders = 0;
    let lifetimeRevenue = 0;
    for (const o of orders) {
      if (o.status !== "cancelled") {
        lifetimeCompletedOrders += 1;
        lifetimeRevenue += Number(o.total_amount || 0);
      }
    }

    const successRate =
      allAttemptedOrders > 0
        ? Math.round((completedOrders / allAttemptedOrders) * 100)
        : null;
    const cancelRate =
      allAttemptedOrders > 0
        ? Math.round(((cancelledOrders + returnedOrders) / allAttemptedOrders) * 100)
        : null;
    const avgOrderValue =
      completedOrders > 0 ? Math.round(completedRevenue / completedOrders) : 0;

    return {
      totalOrders,
      totalUnits,
      completedOrders,
      completedRevenue,
      completedUnits,
      cancelledOrders,
      cancelledRevenue,
      returnedOrders,
      returnedRevenue,
      lifetimeCompletedOrders,
      lifetimeRevenue,
      successRate,
      cancelRate,
      avgOrderValue,
    };
  }, [filteredOrders, orders]);

  const stockMetrics = useMemo(() => {
    let totalPieces = 0;
    let totalValue = 0;
    let lowCount = 0;
    let outCount = 0;

    for (const p of products) {
      const qty = totalStock(p);
      totalPieces += qty;
      if (p.variants && p.variants.length > 0) {
        for (const v of p.variants) {
          totalValue += Number(v.stock || 0) * Number(v.price || 0);
        }
      } else {
        totalValue += Number(p.stock || 0) * Number(p.price || 0);
        if (p.price_no_kol != null) {
          totalValue += Number(p.stock_no_kol || 0) * Number(p.price_no_kol || 0);
        }
      }
      if (qty <= 0) {
        outCount += 1;
      } else if (needsRestock(p)) {
        lowCount += 1;
      }
    }

    return {
      totalPieces,
      totalValue,
      lowCount,
      outCount,
      alertCount: lowCount + outCount,
    };
  }, [products]);

  if (collapsible && !expanded) {
    return (
      <section className="rounded-2xl border border-[#EAE6DA] bg-white p-3.5 shadow-card space-y-2.5">
        <div className="grid grid-cols-3 gap-2 text-center">
          <button
            type="button"
            onClick={onOpenOrders}
            className="rounded-xl bg-[#EAF4EE]/60 px-2 py-2 hover:bg-[#EAF4EE] transition"
          >
            <p className="text-[10px] font-semibold text-slate-500">আজকের বিক্রি</p>
            <p className="mt-0.5 text-sm font-bold text-[#0B462B] tabular-nums">
              {formatNumber(metrics.completedOrders)}টি
            </p>
            <p className="text-[10px] font-semibold text-emerald-700 tabular-nums truncate">
              {formatTaka(metrics.completedRevenue)}
            </p>
          </button>

          <button
            type="button"
            onClick={onOpenProducts}
            className="rounded-xl bg-[#FDF4E3]/70 px-2 py-2 hover:bg-[#FDF4E3] transition"
          >
            <p className="text-[10px] font-semibold text-slate-500">মোট স্টক</p>
            <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
              {formatNumber(stockMetrics.totalPieces)} পিস
            </p>
            <p className="text-[10px] font-semibold text-amber-700 tabular-nums truncate">
              {formatNumber(products.length)}টি পণ্য
            </p>
          </button>

          <button
            type="button"
            onClick={onOpenLowStock}
            className="rounded-xl bg-[#FEECEB]/70 px-2 py-2 hover:bg-[#FEECEB] transition"
          >
            <p className="text-[10px] font-semibold text-slate-500">কম স্টক</p>
            <p className="mt-0.5 text-sm font-bold text-[#DC2626] tabular-nums">
              {formatNumber(stockMetrics.alertCount)}টি
            </p>
            <p className="text-[10px] font-medium text-rose-600 truncate">সতর্কতা</p>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E5E1D5] bg-[#F7F5EE] py-2 text-xs font-bold text-[#0B462B] hover:bg-[#EAE6DA]/70 transition"
        >
          <span>বিস্তারিত হিসাব দেখুন (View More)</span>
          <ChevronDown className="size-4" />
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-3">
      {collapsible && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="inline-flex items-center gap-1 rounded-full border border-[#E5E1D5] bg-white px-3 py-1 text-xs font-semibold text-[#0B462B] shadow-2xs hover:bg-slate-50 transition"
          >
            <span>সংক্ষিপ্ত করুন</span>
            <ChevronUp className="size-3.5" />
          </button>
        </div>
      )}
      {/* 1. Date Range Card */}
      <section className="rounded-2xl border border-[#EAE6DA] bg-white p-3.5 shadow-card space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            সময়সীমা (DATE RANGE)
          </span>
          <span className="text-[11px] font-semibold text-[#0B462B]">
            {preset === "all"
              ? "শুরু থেকে আজ পর্যন্ত"
              : `${formatNumber(metrics.totalOrders)}টি অর্ডার`}
          </span>
        </div>

        {/* Preset Pills */}
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((item) => {
            const active = preset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectPreset(item.id)}
                className={cn(
                  "rounded-xl border px-2.5 py-1.5 text-xs font-medium transition",
                  active
                    ? "border-emerald-500 bg-emerald-50 font-semibold text-[#0B462B] shadow-2xs"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Custom From / To Date Pickers */}
        <div className="grid grid-cols-2 gap-2">
          <label className="block rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
            <span className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <span>শুরু (FROM)</span>
              <Calendar className="size-3 text-slate-400" />
            </span>
            <input
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => handleFromChange(e.target.value)}
              className="mt-0.5 w-full bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
            />
          </label>

          <label className="block rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
            <span className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <span>শেষ (TO)</span>
              <Calendar className="size-3 text-slate-400" />
            </span>
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => handleToChange(e.target.value)}
              className="mt-0.5 w-full bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
            />
          </label>
        </div>
      </section>

      {/* 2. 2x2 Metric Cards with Left Accent Bar */}
      <section className="grid grid-cols-2 gap-3">
        {/* Total Orders */}
        <button
          type="button"
          onClick={onOpenOrders}
          className="rounded-2xl border border-[#EAE6DA] border-l-4 border-l-blue-600 bg-white p-3.5 text-left shadow-card transition hover:border-blue-300"
        >
          <div className="flex items-center gap-2">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <ShoppingBag className="size-4" />
            </div>
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 truncate">
              মোট অর্ডার
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums leading-none">
            {formatNumber(metrics.totalOrders)}
          </p>
          <p className="mt-1 text-xs font-medium text-slate-500 tabular-nums truncate">
            {formatNumber(metrics.totalUnits)} পিস পণ্য
          </p>
        </button>

        {/* Completed Sales */}
        <button
          type="button"
          onClick={onOpenOrders}
          className="rounded-2xl border border-[#EAE6DA] border-l-4 border-l-emerald-600 bg-white p-3.5 text-left shadow-card transition hover:border-emerald-300"
        >
          <div className="flex items-center gap-2">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="size-4" />
            </div>
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 truncate">
              সফল বিক্রি
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums leading-none">
            {formatNumber(metrics.completedOrders)}
          </p>
          <p className="mt-1 text-xs font-semibold text-emerald-700 tabular-nums truncate">
            {formatTaka(metrics.completedRevenue)}
          </p>
        </button>

        {/* Cancelled Orders */}
        <button
          type="button"
          onClick={onOpenOrders}
          className="rounded-2xl border border-[#EAE6DA] border-l-4 border-l-rose-500 bg-white p-3.5 text-left shadow-card transition hover:border-rose-300"
        >
          <div className="flex items-center gap-2">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <XCircle className="size-4" />
            </div>
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 truncate">
              বাতিল অর্ডার
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums leading-none">
            {formatNumber(metrics.cancelledOrders)}
          </p>
          <p className="mt-1 text-xs font-medium text-rose-600 tabular-nums truncate">
            {formatTaka(metrics.cancelledRevenue)}
          </p>
        </button>

        {/* Return Orders */}
        <button
          type="button"
          onClick={onOpenOrders}
          className="rounded-2xl border border-[#EAE6DA] border-l-4 border-l-amber-500 bg-white p-3.5 text-left shadow-card transition hover:border-amber-300"
        >
          <div className="flex items-center gap-2">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <RotateCcw className="size-4" />
            </div>
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 truncate">
              রিটার্ন অর্ডার
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums leading-none">
            {formatNumber(metrics.returnedOrders)}
          </p>
          <p className="mt-1 text-xs font-semibold text-amber-700 tabular-nums truncate">
            {formatTaka(metrics.returnedRevenue)}
          </p>
        </button>
      </section>

      {/* 3. Conversion & Business Summary Card */}
      <section className="rounded-2xl border border-[#EAE6DA] bg-white p-4 shadow-card">
        <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            সার্বিক বিশ্লেষণ (SUMMARY)
          </span>
          <span className="text-[11px] font-semibold text-slate-500">
            মোট পণ্য: {formatNumber(products.length)}টি
          </span>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          <div className="flex items-center justify-between py-2">
            <span className="text-slate-600">অর্ডার সফলতার হার</span>
            <span className="font-bold text-emerald-700 tabular-nums">
              {metrics.successRate !== null ? `${formatNumber(metrics.successRate)}%` : "—"}
            </span>
          </div>

          <div className="flex items-center justify-between py-2">
            <span className="text-slate-600">অর্ডার বাতিলের হার</span>
            <span className="font-bold text-rose-600 tabular-nums">
              {metrics.cancelRate !== null ? `${formatNumber(metrics.cancelRate)}%` : "—"}
            </span>
          </div>

          <div className="flex items-center justify-between py-2">
            <span className="text-slate-600">গড় অর্ডার মূল্য</span>
            <span className="font-bold text-slate-900 tabular-nums">
              {formatTaka(metrics.avgOrderValue)}
            </span>
          </div>

          <div className="flex items-center justify-between py-2">
            <span className="text-slate-600">বিক্রিত পিস (এই সময়ে)</span>
            <span className="font-bold text-slate-900 tabular-nums">
              {formatNumber(metrics.completedUnits)} পিস
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenProducts}
            className="flex w-full items-center justify-between py-2 text-left hover:bg-slate-50/70 rounded transition"
          >
            <span className="text-slate-600">বর্তমান স্টক</span>
            <span className="font-bold text-slate-900 tabular-nums">
              {formatNumber(stockMetrics.totalPieces)} পিস • {formatTaka(stockMetrics.totalValue)}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenLowStock}
            className="flex w-full items-center justify-between py-2 text-left hover:bg-slate-50/70 rounded transition"
          >
            <span className="flex items-center gap-1.5 text-slate-600">
              <AlertTriangle className="size-3.5 text-rose-500" />
              <span>কম স্টক / স্টক শেষ</span>
            </span>
            <span
              className={cn(
                "font-bold tabular-nums",
                stockMetrics.alertCount > 0 ? "text-rose-600" : "text-emerald-700",
              )}
            >
              {formatNumber(stockMetrics.lowCount)}টি কম • {formatNumber(stockMetrics.outCount)}টি শেষ
            </span>
          </button>

          <div className="flex items-center justify-between pt-2.5">
            <span className="font-semibold text-slate-700">সর্বমোট লাইফটাইম বিক্রি</span>
            <span className="font-bold text-[#0B462B] tabular-nums">
              {formatTaka(metrics.lifetimeRevenue)} ({formatNumber(metrics.lifetimeCompletedOrders)}টি)
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
