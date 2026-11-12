import { describe, expect, it } from "vitest";
import {
  filterProducts,
  paginate,
  stockValue,
  summarizeCatalog,
  totalStock,
  uniquePrices,
  variantsOf,
} from "@/lib/catalog";
import { fitWithin } from "@/lib/image-resize";

const make = (
  name: string,
  price: number,
  priceNoKol: number | null = null,
  stock = 10,
  stockNoKol = 0,
) => ({
  name,
  price,
  stock,
  price_no_kol: priceNoKol,
  stock_no_kol: stockNoKol,
});

describe("bedsheet listing rules", () => {
  it("shows 50 bedsheets per page", () => {
    const items = Array.from({ length: 120 }, (_, i) => i);
    const first = paginate(items, 1);
    expect(first.items).toHaveLength(50);
    expect(first.pageCount).toBe(3);
    expect(paginate(items, 3).items).toHaveLength(20);
  });

  it("clamps an out-of-range page to the last page", () => {
    expect(paginate([1, 2, 3], 9).page).toBe(1);
  });

  it("price chips list each distinct price once, lowest first", () => {
    const list = [make("a", 1240), make("b", 1080, 980), make("c", 1080)];
    expect(uniquePrices(list)).toEqual([980, 1080, 1240]);
  });

  it("clicking ৳1240 shows only bedsheets at ৳1240", () => {
    const list = [make("a", 1240), make("b", 1080), make("c", 1240)];
    expect(filterProducts(list, { q: "", stock: "all", price: 1240 }).map((p) => p.name)).toEqual([
      "a",
      "c",
    ]);
  });

  it("price filter also matches the কোল ছাড়া price", () => {
    const list = [make("a", 1080, 980), make("b", 1080)];
    expect(filterProducts(list, { q: "", stock: "all", price: 980 }).map((p) => p.name)).toEqual([
      "a",
    ]);
  });

  it("price filter works together with search", () => {
    const list = [make("blue", 1080), make("red", 1080), make("blue big", 1240)];
    expect(
      filterProducts(list, { q: "blue", stock: "all", price: 1080 }).map((p) => p.name),
    ).toEqual(["blue"]);
  });

  it("কোল ছাড়া exists only when it has a price", () => {
    expect(variantsOf(make("a", 1080)).map((v) => v.label)).toEqual(["কোল সহ"]);
    expect(variantsOf(make("b", 1080, 980)).map((v) => v.price)).toEqual([1080, 980]);
  });

  it("supports bedsheet with only কোল ছাড়া", () => {
    const onlyNoKol = make("c", 0, 980, 0, 20);
    const vs = variantsOf(onlyNoKol);
    expect(vs).toHaveLength(1);
    expect(vs[0]?.label).toBe("কোল ছাড়া");
    expect(vs[0]?.price).toBe(980);
    expect(vs[0]?.stock).toBe(20);
    expect(totalStock(onlyNoKol)).toBe(20);
    expect(stockValue(onlyNoKol)).toBe(19600);
  });

  it("filters products by variant (kol vs no_kol)", () => {
    const list = [
      make("only-kol", 1080, null, 10, 0),
      make("only-no-kol", 0, 980, 0, 15),
      make("both", 1080, 980, 5, 5),
    ];
    expect(
      filterProducts(list, { q: "", stock: "all", variant: "kol", price: null }).map((p) => p.name),
    ).toEqual(["only-kol", "both"]);
    expect(
      filterProducts(list, { q: "", stock: "all", variant: "no_kol", price: null }).map(
        (p) => p.name,
      ),
    ).toEqual(["only-no-kol", "both"]);
    expect(
      filterProducts(list, { q: "", stock: "all", variant: "all", price: null }).map((p) => p.name),
    ).toEqual(["only-kol", "only-no-kol", "both"]);
  });

  it("filters products by variant combined with stock status", () => {
    const list = [
      make("a", 1080, 980, 10, 0), // kol is ok (10), no_kol is out (0)
      make("b", 1080, 980, 0, 10), // kol is out (0), no_kol is ok (10)
    ];
    // Asking for no_kol that are out of stock
    expect(
      filterProducts(list, { q: "", stock: "out", variant: "no_kol", price: null }).map(
        (p) => p.name,
      ),
    ).toEqual(["a"]);
    // Asking for kol that are out of stock
    expect(
      filterProducts(list, { q: "", stock: "out", variant: "kol", price: null }).map((p) => p.name),
    ).toEqual(["b"]);
  });

  it("photos shrink to at most 1200px, keeping their shape", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1200, height: 900 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("summarizes stock status, variants, price range, and per-price breakdown", () => {
    const list = [
      make("ok-item", 1080, 980, 8, 2), // total 10 (ok) -> kol 8*1080=8640, noKol 2*980=1960
      make("low-item", 1080, null, 3, 0), // total 3 (low) -> kol 3*1080=3240
      make("out-item", 1240, null, 0, 0), // total 0 (out)
    ];
    const summary = summarizeCatalog(list);
    expect(summary.count).toBe(3);
    expect(summary.okCount).toBe(1);
    expect(summary.lowCount).toBe(1);
    expect(summary.outCount).toBe(1);
    expect(summary.kolStock).toBe(11);
    expect(summary.kolValue).toBe(11880);
    expect(summary.noKolStock).toBe(2);
    expect(summary.noKolValue).toBe(1960);
    expect(summary.totalStock).toBe(13);
    expect(summary.totalValue).toBe(13840);
    expect(summary.minPrice).toBe(980);
    expect(summary.maxPrice).toBe(1240);
    expect(summary.priceBreakdown).toEqual([
      { price: 980, designCount: 1, stock: 2, value: 1960 },
      { price: 1080, designCount: 2, stock: 11, value: 11880 },
      { price: 1240, designCount: 1, stock: 0, value: 0 },
    ]);
  });
});
