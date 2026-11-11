import { Link } from "@tanstack/react-router";
import { Minus, Package, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNumber, formatTaka, stockStatus, type Product } from "@/lib/products";
import { variantsOf, type Variant } from "@/lib/catalog";
import { cn } from "@/lib/utils";

type Props = {
  product: Product;
  index: number;
  onEdit: () => void;
  onDelete: () => void;
  onStep: (variant: Variant, delta: number) => void;
  busy: boolean;
};

export const statusStyle = {
  out: { label: "স্টক শেষ", cls: "bg-destructive text-destructive-foreground" },
  low: { label: "কম আছে", cls: "bg-warning text-warning-foreground" },
  ok: { label: "আছে", cls: "bg-success text-success-foreground" },
} as const;

export function ProductCard({ product, index, onEdit, onDelete, onStep, busy }: Props) {
  const variants = variantsOf(product);
  const imgSrc = product.thumbSrc ?? product.imageSrc;
  return (
    <article
      className="animate-rise flex gap-3 rounded-2xl border bg-card p-3 shadow-card"
      style={{ animationDelay: `${Math.min(index, 10) * 40}ms` }}
    >
      <Link
        to="/products/$id"
        params={{ id: product.id }}
        className="aspect-square w-24 shrink-0 self-start overflow-hidden rounded-xl bg-muted sm:w-28"
        aria-label={`${product.name} বিস্তারিত`}
      >
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={product.name}
            loading={index < 8 ? "eager" : "lazy"}
            fetchPriority={index < 4 ? "high" : "auto"}
            decoding="async"
            width={112}
            height={112}
            className="size-full object-cover"
          />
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
            <Button
              variant="ghost"
              size="icon"
              onClick={onDelete}
              aria-label="মুছুন"
              className="text-destructive hover:text-destructive"
            >
              <Trash2 />
            </Button>
          </div>
        </div>

        <div className="mt-1 space-y-1.5">
          {variants.map((v) => {
            const status = statusStyle[stockStatus(v.stock)];
            return (
              <div key={v.key} className="flex items-center justify-between gap-2">
                <Link
                  to="/products/$id"
                  params={{ id: product.id }}
                  className="min-w-0 leading-tight"
                >
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <span
                      className={cn("size-2 rounded-full min-[400px]:hidden", status.cls)}
                      aria-label={status.label}
                    />
                    {v.label}
                  </span>
                  <span className="font-display text-lg text-primary">{formatTaka(v.price)}</span>
                </Link>
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "hidden rounded-full px-2 py-0.5 text-[11px] font-semibold min-[400px]:inline",
                      status.cls,
                    )}
                  >
                    {status.label}
                  </span>
                  <Button
                    variant="stepper"
                    size="icon"
                    className="size-8"
                    disabled={busy || v.stock <= 0}
                    onClick={() => onStep(v, -1)}
                    aria-label={`${v.label} স্টক কমান`}
                  >
                    <Minus />
                  </Button>
                  <span className="min-w-8 text-center text-lg font-bold tabular-nums">
                    {formatNumber(v.stock)}
                  </span>
                  <Button
                    variant="stepper"
                    size="icon"
                    className="size-8"
                    disabled={busy}
                    onClick={() => onStep(v, 1)}
                    aria-label={`${v.label} স্টক বাড়ান`}
                  >
                    <Plus />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </article>
  );
}
