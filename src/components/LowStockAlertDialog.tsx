import { Link } from "@tanstack/react-router";
import { Bell, ArrowRight, Users } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/products";
import { totalStock } from "@/lib/catalog";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lowStockProducts: any[];
  pendingEmployees?: any[];
  isAdmin: boolean;
  onRequireAdmin?: () => void;
};

export function LowStockAlertDialog({
  open,
  onOpenChange,
  lowStockProducts,
  pendingEmployees = [],
  isAdmin,
  onRequireAdmin,
}: Props) {
  const totalCount = lowStockProducts.length + (isAdmin ? pendingEmployees.length : 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[340px] rounded-3xl border-2 border-[#E7E3D8] bg-[#FFFDF8] p-5 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="relative flex size-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-500">
            <Bell className="size-7 fill-amber-400 text-amber-500" />
            <span className="absolute -right-1.5 -top-1.5 flex min-w-5 h-5 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[11px] font-bold text-white shadow">
              {formatNumber(totalCount)}
            </span>
          </div>
          <DialogTitle className="font-display text-lg font-bold text-[#DC2626]">
            সতর্কতা ও নোটিফিকেশন
          </DialogTitle>
        </div>

        {/* Pending Employee Requests (Admin only) */}
        {isAdmin && pendingEmployees.length > 0 && (
          <div className="mt-2 rounded-2xl border border-amber-200 bg-amber-50/90 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <Users className="size-4 text-amber-600" />
                এমপ্লয়ী রিকোয়েস্ট ({formatNumber(pendingEmployees.length)})
              </span>
              <Link
                to="/admin/employees"
                onClick={() => onOpenChange(false)}
                className="text-[11px] font-bold text-[#0B462B] hover:underline"
              >
                অ্যাপ্রুভ করুন →
              </Link>
            </div>
            <ul className="space-y-1">
              {pendingEmployees.slice(0, 3).map((emp: any) => (
                <li
                  key={emp.id}
                  className="flex items-center justify-between text-[11px] text-amber-950 bg-white/80 rounded-lg px-2.5 py-1"
                >
                  <span className="font-semibold truncate">{emp.name}</span>
                  <span className="font-mono text-amber-700">{emp.employee_id}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-2 space-y-2.5">
          <p className="text-xs font-medium text-slate-600">
            নিচের পণ্যগুলোর স্টক কমে গেছে:
          </p>

          {lowStockProducts.length === 0 ? (
            <div className="rounded-xl bg-emerald-50 p-4 text-center text-xs font-medium text-emerald-800">
              সব পণ্যের স্টক পর্যাপ্ত আছে।
            </div>
          ) : (
            <ul className="max-h-52 space-y-2 overflow-y-auto pr-1">
              {lowStockProducts.slice(0, 8).map((p: any) => {
                const stock = totalStock(p);
                const firstVar = p.variants?.[0]?.size_label;
                return (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs border border-slate-100 shadow-2xs"
                  >
                    <Link
                      to="/products/$id"
                      params={{ id: p.id }}
                      onClick={() => onOpenChange(false)}
                      className="flex items-center gap-2 min-w-0 font-semibold text-slate-800 hover:text-[#0B462B]"
                    >
                      <span className="size-1.5 shrink-0 rounded-full bg-slate-700" />
                      <span className="truncate">
                        {p.name}
                        {firstVar ? ` (${firstVar})` : ""}
                      </span>
                    </Link>
                    <span className="shrink-0 font-bold text-[#DC2626] tabular-nums">
                      - {formatNumber(stock)} পিস
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="mt-3">
          {isAdmin ? (
            <Button
              asChild
              className="w-full h-11 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-sm shadow-md"
              onClick={() => onOpenChange(false)}
            >
              <Link to="/admin/inventory">
                বিস্তারিত দেখুন
                <ArrowRight className="size-4 ml-1.5" />
              </Link>
            </Button>
          ) : (
            <Button
              type="button"
              className="w-full h-11 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-sm shadow-md"
              onClick={() => {
                onOpenChange(false);
                onRequireAdmin?.();
              }}
            >
              বিস্তারিত দেখুন
              <ArrowRight className="size-4 ml-1.5" />
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
