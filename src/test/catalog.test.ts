import { describe, expect, it } from "vitest";
import { filterProducts, paginate, uniquePrices, variantsOf } from "@/lib/catalog";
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

  it("photos shrink to at most 1200px, keeping their shape", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1200, height: 900 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
