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
  isAdmin?: boolean;
};

export const statusStyle = {
  out: { label: "স্টক শেষ", cls: "bg-destructive text-destructive-foreground" },
  low: { label: "কম আছে", cls: "bg-warning text-warning-foreground" },
  ok: { label: "আছে", cls: "bg-success text-success-foreground" },
} as const;

export function ProductCard({
  product,
  index,
  onEdit,
  onDelete,
  onStep,
  busy,
  isAdmin = false,
}: Props) {
  const variants = variantsOf(product);
  const kolVariant = variants.find((v) => v.key === "kol");
  const noKolVariant = variants.find((v) => v.key === "no_kol");
  const imgSrc = product.thumbSrc ?? product.imageSrc;

  const renderActiveVariant = (v: Variant) => {
    const isOutOfStock = v.stock <= 0;
    const status = statusStyle[stockStatus(v.stock)];
    return (
      <div key={v.key} className="flex items-center justify-between gap-2">
        <Link to="/products/$id" params={{ id: product.id }} className="min-w-0 leading-tight">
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
            disabled={!isAdmin || busy || isOutOfStock}
            onClick={() => onStep(v, -1)}
            aria-label={`${v.label} স্টক কমান`}
          >
            <Minus />
          </Button>
          <span className="min-w-8 text-center text-lg font-bold tabular-nums">
            {isOutOfStock ? (
              <span className="text-xs font-bold text-destructive">নেই</span>
            ) : (
              formatNumber(v.stock)
            )}
          </span>
          <Button
            variant="stepper"
            size="icon"
            className="size-8"
            disabled={!isAdmin || busy}
            onClick={() => onStep(v, 1)}
            aria-label={`${v.label} স্টক বাড়ান`}
          >
            <Plus />
          </Button>
        </div>
      </div>
    );
  };

  const renderMissingVariant = (label: string) => (
    <div
      key={label}
      className="flex items-center justify-between gap-2 py-1 text-xs text-muted-foreground"
    >
      <span className="flex items-center gap-1.5 font-medium">
        <span className="size-1.5 rounded-full bg-muted-foreground/30" />
        {label}
      </span>
      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
        নেই
      </span>
    </div>
  );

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
          {isAdmin ? (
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
          ) : (
            <div className="-mr-1 -mt-1 flex shrink-0 opacity-40">
              <Button variant="ghost" size="icon" disabled aria-label="এডিট (লক)">
                <Pencil />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                disabled
                aria-label="মুছুন (লক)"
                className="text-muted-foreground"
              >
                <Trash2 />
              </Button>
            </div>
          )}
        </div>

        <div className="mt-1 space-y-1.5">
          {kolVariant ? renderActiveVariant(kolVariant) : renderMissingVariant("কোল সহ")}
          {noKolVariant ? renderActiveVariant(noKolVariant) : renderMissingVariant("কোল ছাড়া")}
        </div>
      </div>
    </article>
  );
}
