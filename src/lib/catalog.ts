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

/** কোল সহ always exists; কোল ছাড়া exists only when it has a price. */
export function variantsOf(p: CatalogItem): Variant[] {
  const list: Variant[] = [
    { key: "kol", label: "কোল সহ", price: Number(p.price), stock: p.stock, stockField: "stock" },
  ];
  if (p.price_no_kol !== null && p.price_no_kol !== "") {
    list.push({
      key: "no_kol",
      label: "কোল ছাড়া",
      price: Number(p.price_no_kol),
      stock: p.stock_no_kol,
      stockField: "stock_no_kol",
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
export type ListFilters = { q: string; stock: StockFilter; price: number | null };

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
