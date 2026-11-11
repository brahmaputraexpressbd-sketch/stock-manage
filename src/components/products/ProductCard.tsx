import { Link } from "@tanstack/react-router";
import { Minus, Package, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNumber, formatTaka, stockStatus, type Product } from "@/lib/products";
import { cn } from "@/lib/utils";

type Props = {
  product: Product;
  index: number;
  onEdit: () => void;
  onDelete: () => void;
  onStep: (delta: number) => void;
  busy: boolean;
};

export const statusStyle = {
  out: { label: "স্টক শেষ", cls: "bg-destructive text-destructive-foreground" },
  low: { label: "কম আছে", cls: "bg-warning text-warning-foreground" },
  ok: { label: "আছে", cls: "bg-success text-success-foreground" },
} as const;

export function ProductCard({ product, index, onEdit, onDelete, onStep, busy }: Props) {
  const status = statusStyle[stockStatus(product.stock)];
  return (
    <article
      className="animate-rise flex gap-3 rounded-2xl border bg-card p-3 shadow-card"
      style={{ animationDelay: `${Math.min(index, 10) * 40}ms` }}
    >
      <Link
        to="/products/$id"
        params={{ id: product.id }}
        className="size-24 shrink-0 overflow-hidden rounded-xl bg-muted"
        aria-label={`${product.name} বিস্তারিত`}
      >
        {product.imageSrc ? (
          <img src={product.imageSrc} alt={product.name} loading="lazy" className="size-full object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <Package className="size-8" />
          </div>
        )}
      </Link>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <Link to="/products/$id" params={{ id: product.id }} className="min-w-0">
            <h3 className="line-clamp-2 font-semibold leading-snug">{product.name}</h3>
            {product.note && (
              <p className="line-clamp-1 text-xs text-muted-foreground">নোট: {product.note}</p>
            )}
          </Link>
          <div className="-mr-1 -mt-1 flex shrink-0">
            <Button variant="ghost" size="icon" onClick={onEdit} aria-label="এডিট">
              <Pencil />
            </Button>
            <Button variant="ghost" size="icon" onClick={onDelete} aria-label="মুছুন" className="text-destructive hover:text-destructive">
              <Trash2 />
            </Button>
          </div>
        </div>

        <Link to="/products/$id" params={{ id: product.id }} className="font-display text-xl text-primary">
          {formatTaka(Number(product.price))}
        </Link>

        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", status.cls)}>
            {status.label}
          </span>
          <div className="flex items-center gap-1.5">
            <Button variant="stepper" size="icon" className="size-8" disabled={busy || product.stock <= 0} onClick={() => onStep(-1)} aria-label="স্টক কমান">
              <Minus />
            </Button>
            <span className="min-w-10 text-center text-lg font-bold tabular-nums">{formatNumber(product.stock)}</span>
            <Button variant="stepper" size="icon" className="size-8" disabled={busy} onClick={() => onStep(1)} aria-label="স্টক বাড়ান">
              <Plus />
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}
