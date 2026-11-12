// Pure listing logic (no network): kol variants, stock status, price chips, filters, pagination.
export const LOW_STOCK_LIMIT = 5;
export const PAGE_SIZE = 50;

export type StockStatus = "out" | "low" | "ok";
export function stockStatus(stock: number): StockStatus {
  if (stock <= 0) return "out";
  if (stock <= LOW_STOCK_LIMIT) return "low";
  return "ok";
}

export type CatalogItem = {
  name: string;
  price: number | string;
  stock: number;
  price_no_kol: number | string | null;
  stock_no_kol: number;
};

export type VariantKey = "kol" | "no_kol";
export type Variant = {
  key: VariantKey;
  label: string;
  price: number;
  stock: number;
  stockField: "stock" | "stock_no_kol";
};

/**
 * Returns available variants.
 * A product can have "কোল সহ", "কোল ছাড়া", or both.
 * If price_no_kol is set, "কোল ছাড়া" exists.
 * "কোল সহ" exists if price > 0, or if "কোল ছাড়া" is not set.
 */
export function variantsOf(p: CatalogItem): Variant[] {
  const list: Variant[] = [];
  const hasNoKol = p.price_no_kol !== null && p.price_no_kol !== "" && Number(p.price_no_kol) > 0;
  const hasKol = Number(p.price) > 0 || (!hasNoKol && p.price !== null && p.price !== "");

  if (hasKol) {
    list.push({
      key: "kol",
      label: "কোল সহ",
      price: Number(p.price || 0),
      stock: p.stock ?? 0,
      stockField: "stock",
    });
  }
  if (hasNoKol) {
    list.push({
      key: "no_kol",
      label: "কোল ছাড়া",
      price: Number(p.price_no_kol),
      stock: p.stock_no_kol ?? 0,
      stockField: "stock_no_kol",
    });
  }
  if (list.length === 0) {
    list.push({
      key: "kol",
      label: "কোল সহ",
      price: Number(p.price || 0),
      stock: p.stock ?? 0,
      stockField: "stock",
    });
  }
  return list;
}

export const totalStock = (p: CatalogItem) => variantsOf(p).reduce((s, v) => s + v.stock, 0);
export const stockValue = (p: CatalogItem) =>
  variantsOf(p).reduce((s, v) => s + v.stock * v.price, 0);

/** Needs attention when any version is low or out. */
export const needsRestock = (p: CatalogItem) =>
  variantsOf(p).some((v) => stockStatus(v.stock) !== "ok");

/** Every distinct price (either version), ascending. */
export function uniquePrices(products: CatalogItem[]): number[] {
  const set = new Set<number>();
  products.forEach((p) => variantsOf(p).forEach((v) => set.add(v.price)));
  return [...set].sort((a, b) => a - b);
}

export type StockFilter = "all" | "low" | "out";
export type VariantFilter = "all" | "kol" | "no_kol";
export type ListFilters = {
  q: string;
  stock: StockFilter;
  variant?: VariantFilter;
  price: number | null;
};

export function filterProducts<T extends CatalogItem>(products: T[], f: ListFilters): T[] {
  const q = f.q.trim().toLowerCase();
  return products.filter((p) => {
    if (q && !p.name.toLowerCase().includes(q)) return false;
    const vs = variantsOf(p);
    if (f.variant === "kol" && !vs.some((v) => v.key === "kol")) return false;
    if (f.variant === "no_kol" && !vs.some((v) => v.key === "no_kol")) return false;

    const targetVs = !f.variant || f.variant === "all" ? vs : vs.filter((v) => v.key === f.variant);

    if (f.price !== null && !targetVs.some((v) => v.price === f.price)) return false;
    if (f.stock === "low") return targetVs.some((v) => stockStatus(v.stock) === "low");
    if (f.stock === "out") return targetVs.some((v) => stockStatus(v.stock) === "out");
    return true;
  });
}

export function paginate<T>(items: T[], page: number, size = PAGE_SIZE) {
  const pageCount = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pageCount);
  return { items: items.slice((current - 1) * size, current * size), page: current, pageCount };
}

/** Page numbers to show, with "gap" markers, e.g. [1, "gap", 4, 5, 6, "gap", 10]. */
export function pageList(page: number, pageCount: number): (number | "gap")[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const out: (number | "gap")[] = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(pageCount - 1, page + 1);
  if (start > 2) out.push("gap");
  for (let i = start; i <= end; i++) out.push(i);
  if (end < pageCount - 1) out.push("gap");
  out.push(pageCount);
  return out;
}

export type PriceBreakdown = {
  price: number;
  designCount: number;
  stock: number;
  value: number;
};

export type CatalogSummary = {
  count: number;
  totalStock: number;
  totalValue: number;
  avgPrice: number;
  minPrice: number | null;
  maxPrice: number | null;
  okCount: number;
  lowCount: number;
  outCount: number;
  kolStock: number;
  kolValue: number;
  noKolStock: number;
  noKolValue: number;
  priceBreakdown: PriceBreakdown[];
};

/** Computes aggregate stock, value, status counts, variant totals, and per-price breakdown. */
export function summarizeCatalog<T extends CatalogItem>(products: T[]): CatalogSummary {
  let okCount = 0;
  let lowCount = 0;
  let outCount = 0;
  let kolStock = 0;
  let kolValue = 0;
  let noKolStock = 0;
  let noKolValue = 0;
  let priceSum = 0;

  const byPrice = new Map<number, { designs: Set<number>; stock: number; value: number }>();

  products.forEach((p, idx) => {
    const status = stockStatus(totalStock(p));
    if (status === "ok") okCount += 1;
    else if (status === "low") lowCount += 1;
    else outCount += 1;

    const vs = variantsOf(p);
    priceSum += vs[0]?.price ?? Number(p.price || 0);

    for (const v of vs) {
      const val = v.stock * v.price;
      if (v.key === "kol") {
        kolStock += v.stock;
        kolValue += val;
      } else {
        noKolStock += v.stock;
        noKolValue += val;
      }
      let bucket = byPrice.get(v.price);
      if (!bucket) {
        bucket = { designs: new Set<number>(), stock: 0, value: 0 };
        byPrice.set(v.price, bucket);
      }
      bucket.designs.add(idx);
      bucket.stock += v.stock;
      bucket.value += val;
    }
  });

  const priceBreakdown: PriceBreakdown[] = [...byPrice.entries()]
    .sort(([a], [b]) => a - b)
    .map(([price, b]) => ({
      price,
      designCount: b.designs.size,
      stock: b.stock,
      value: b.value,
    }));

  return {
    count: products.length,
    totalStock: kolStock + noKolStock,
    totalValue: kolValue + noKolValue,
    avgPrice: products.length > 0 ? Math.round(priceSum / products.length) : 0,
    minPrice: priceBreakdown[0]?.price ?? null,
    maxPrice: priceBreakdown.at(-1)?.price ?? null,
    okCount,
    lowCount,
    outCount,
    kolStock,
    kolValue,
    noKolStock,
    noKolValue,
    priceBreakdown,
  };
}
