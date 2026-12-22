// Dynamic Catalog & Variant logic for Brahmaputra Lifestyle
export const LOW_STOCK_LIMIT = 5;
export const PAGE_SIZE = 50;

export type StockStatus = "out" | "low" | "ok";
export function stockStatus(stock: number): StockStatus {
  if (stock <= 0) return "out";
  if (stock <= LOW_STOCK_LIMIT) return "low";
  return "ok";
}

export type Variant = {
  key: string;
  label: string;
  price: number;
  stock: number;
  id?: string;
};

export type CatalogItem = {
  id?: string;
  name: string;
  price: number | string;
  stock: number;
  price_no_kol?: number | string | null;
  stock_no_kol?: number;
  variants?: any[];
};

/**
 * Returns available variants dynamically.
 * Works for any product: Saree, Three-piece (S, M, L, XL), Shoes (39, 40, 41), Bedsheets (Queen, King)
 */
export function variantsOf(p: CatalogItem): Variant[] {
  // 1. If product has dynamic variants from product_variants table
  if (p.variants && Array.isArray(p.variants) && p.variants.length > 0) {
    return p.variants.map((v: any, idx: number) => ({
      key: v.id || `v-${idx}`,
      id: v.id,
      label: v.size_label || `সাইজ ${idx + 1}`,
      price: Number(v.price || 0),
      stock: Number(v.stock || 0),
    }));
  }

  // 2. Legacy fallback if old bedsheet data without variants
  const list: Variant[] = [];
  const hasNoKol = p.price_no_kol !== null && p.price_no_kol !== undefined && p.price_no_kol !== "" && Number(p.price_no_kol) > 0;
  const hasMain = Number(p.price) > 0 || (!hasNoKol && p.price !== null && p.price !== "");

  if (hasMain) {
    list.push({
      key: "main",
      label: hasNoKol ? "কোল সহ" : "স্ট্যান্ডার্ড",
      price: Number(p.price || 0),
      stock: p.stock ?? 0,
    });
  }
  if (hasNoKol) {
    list.push({
      key: "no_kol",
      label: "কোল ছাড়া",
      price: Number(p.price_no_kol),
      stock: p.stock_no_kol ?? 0,
    });
  }

  if (list.length === 0) {
    list.push({
      key: "std",
      label: "স্ট্যান্ডার্ড",
      price: Number(p.price || 0),
      stock: p.stock ?? 0,
    });
  }

  return list;
}

/** Total stock count across all sizes/variants */
export const totalStock = (p: CatalogItem): number => {
  return variantsOf(p).reduce((sum, v) => sum + v.stock, 0);
};

/** Total stock monetary value (Stock * Price) across all sizes/variants */
export const stockValue = (p: CatalogItem): number => {
  return variantsOf(p).reduce((sum, v) => sum + (v.stock * v.price), 0);
};

/** Needs restock if any size/variant is low or out */
export const needsRestock = (p: CatalogItem): boolean => {
  return variantsOf(p).some((v) => stockStatus(v.stock) !== "ok");
};

/** Every distinct price across all products and sizes */
export function uniquePrices(products: CatalogItem[]): number[] {
  const set = new Set<number>();
  products.forEach((p) => variantsOf(p).forEach((v) => set.add(v.price)));
  return [...set].sort((a, b) => a - b);
}

export type StockFilter = "all" | "low" | "out";
export type ListFilters = {
  q: string;
  stock: StockFilter;
  price: number | null;
};

export function filterProducts<T extends CatalogItem>(products: T[], f: ListFilters): T[] {
  const q = f.q.trim().toLowerCase();
  return products.filter((p) => {
    if (q && !p.name.toLowerCase().includes(q)) return false;
    const vs = variantsOf(p);
    if (f.price !== null && !vs.some((v) => v.price === f.price)) return false;
    if (f.stock === "low") return vs.some((v) => stockStatus(v.stock) === "low");
    if (f.stock === "out") return vs.some((v) => stockStatus(v.stock) === "out");
    return true;
  });
}

export function paginate<T>(items: T[], page: number, size = PAGE_SIZE) {
  const pageCount = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pageCount);
  return { items: items.slice((current - 1) * size, current * size), page: current, pageCount };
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
  sizeBreakdown: { size: string; count: number; stock: number; value: number }[];
};

/** Comprehensive catalog and size breakdown summary */
export function summarizeCatalog<T extends CatalogItem>(products: T[]): CatalogSummary {
  let okCount = 0;
  let lowCount = 0;
  let outCount = 0;
  let totalStockCount = 0;
  let totalStockVal = 0;
  let priceSum = 0;

  const sizeMap = new Map<string, { count: number; stock: number; value: number }>();

  products.forEach((p) => {
    const pStock = totalStock(p);
    const status = stockStatus(pStock);
    if (status === "ok") okCount += 1;
    else if (status === "low") lowCount += 1;
    else outCount += 1;

    const vs = variantsOf(p);
    priceSum += vs[0]?.price ?? Number(p.price || 0);

    for (const v of vs) {
      const val = v.stock * v.price;
      totalStockCount += v.stock;
      totalStockVal += val;

      const sizeKey = v.label;
      const existing = sizeMap.get(sizeKey) || { count: 0, stock: 0, value: 0 };
      existing.count += 1;
      existing.stock += v.stock;
      existing.value += val;
      sizeMap.set(sizeKey, existing);
    }
  });

  const sizeBreakdown = Array.from(sizeMap.entries()).map(([size, stat]) => ({
    size,
    ...stat,
  }));

  return {
    count: products.length,
    totalStock: totalStockCount,
    totalValue: totalStockVal,
    avgPrice: products.length > 0 ? Math.round(priceSum / products.length) : 0,
    minPrice: null,
    maxPrice: null,
    okCount,
    lowCount,
    outCount,
    sizeBreakdown,
  };
}
