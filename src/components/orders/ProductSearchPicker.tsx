import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Package, Search } from "lucide-react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { formatNumber, formatTaka, resolveProductImages } from "@/lib/products";
import { totalStock } from "@/lib/catalog";
import { categoriesQueryKey, type Category } from "@/lib/types";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;

type Props = {
  value: string;
  selectedProduct?: any;
  onSelect: (product: any) => void;
};

export function ProductSearchPicker({ value, selectedProduct, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchText.trim()), 250);
    return () => clearTimeout(t);
  }, [searchText]);

  const { data: categories = [] } = useQuery({
    queryKey: categoriesQueryKey,
    enabled: open,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("categories")
        .select("*")
        .order("sort_order", { ascending: true });
      if (error) return [];
      return (data ?? []) as Category[];
    },
  });

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
  } = useInfiniteQuery({
    queryKey: ["order-product-picker", debouncedQuery, selectedCategoryId],
    initialPageParam: 0,
    enabled: open,
    queryFn: async ({ pageParam }) => {
      const from = pageParam * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = (supabase as any)
        .from("products")
        .select("*, variants:product_variants(*)")
        .order("name", { ascending: true })
        .range(from, to);

      if (selectedCategoryId !== "all") {
        query = query.eq("category_id", selectedCategoryId);
      }

      if (debouncedQuery) {
        query = query.ilike("name", `%${debouncedQuery}%`);
      }

      const { data: rows, error } = await query;
      if (error) throw error;
      return resolveProductImages(rows ?? []);
    },
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length === PAGE_SIZE ? allPages.length : undefined,
  });

  const products = data?.pages.flat() ?? [];

  const handleScroll = () => {
    const el = listRef.current;
    if (!el || !hasNextPage || isFetchingNextPage) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 40) {
      fetchNextPage();
    }
  };

  const triggerThumb = selectedProduct?.thumbSrc || selectedProduct?.imageSrc;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex h-9 min-w-0 flex-1 items-center justify-between gap-1.5 rounded-lg border border-input bg-white px-2 text-left text-xs font-medium text-slate-800 hover:border-[#0B462B]/40 focus:outline-none focus:ring-2 focus:ring-[#0B462B]/30"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {triggerThumb && (
              <img
                src={triggerThumb}
                alt=""
                className="size-6 shrink-0 rounded object-cover bg-slate-100"
              />
            )}
            <span className="truncate">
              {selectedProduct?.name || (value ? "নির্বাচিত পণ্য" : "পণ্য খুঁজুন / বাছাই করুন")}
            </span>
          </div>
          <ChevronDown className="size-3.5 shrink-0 text-slate-400" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        className="w-72 p-0 rounded-xl border border-[#E7E3D8] bg-white shadow-xl"
      >
        {/* Search Input + Category Filter Pills */}
        <div className="border-b border-slate-100 p-2 space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              autoFocus
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="পণ্যের নাম লিখে খুঁজুন..."
              className="h-8 rounded-lg pl-8 pr-2 text-xs bg-[#F7F5EE]/60 border-[#E7E3D8]"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedCategoryId("all")}
              className={cn(
                "rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors",
                selectedCategoryId === "all"
                  ? "bg-[#0B462B] text-white shadow-xs"
                  : "bg-white text-slate-600 border border-[#E5E1D5] hover:border-slate-300",
              )}
            >
              সব
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCategoryId(c.id)}
                className={cn(
                  "rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors",
                  selectedCategoryId === c.id
                    ? "bg-[#0B462B] text-white shadow-xs"
                    : "bg-white text-slate-600 border border-[#E5E1D5] hover:border-slate-300",
                )}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        {/* Scroll-Paginated Product List */}
        <div
          ref={listRef}
          onScroll={handleScroll}
          className="max-h-56 overflow-y-auto p-1.5 space-y-0.5"
        >
          {isLoading ? (
            <div className="flex items-center justify-center py-6 text-xs text-slate-500 gap-2">
              <Loader2 className="size-4 animate-spin text-[#0B462B]" />
              <span>খোঁজা হচ্ছে...</span>
            </div>
          ) : products.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">কোনো পণ্য পাওয়া যায়নি</p>
          ) : (
            <>
              {products.map((p: any) => {
                const stock = totalStock(p);
                const firstVar = p.variants?.[0];
                const price = Number(firstVar?.price ?? p.price ?? 0);
                const isSelected = p.id === value;
                const thumb = p.thumbSrc || p.imageSrc;

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelect(p);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-2.5 rounded-lg px-2 py-1.5 text-left text-xs transition-colors",
                      isSelected
                        ? "bg-[#0B462B]/10 text-[#0B462B] font-semibold"
                        : "hover:bg-slate-100 text-slate-800",
                    )}
                  >
                    <div className="size-9 shrink-0 overflow-hidden rounded-lg bg-slate-100 border border-slate-200/70 flex items-center justify-center">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={p.name}
                          className="size-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <Package className="size-4 text-slate-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{p.name}</p>
                      <p className="text-[10px] text-slate-500 tabular-nums">
                        {formatTaka(price)} • স্টক: {formatNumber(stock)}
                      </p>
                    </div>
                    {isSelected && <Check className="size-3.5 shrink-0 text-[#0B462B]" />}
                  </button>
                );
              })}

              {isFetchingNextPage && (
                <div className="flex items-center justify-center py-2 text-[11px] text-slate-500 gap-1.5">
                  <Loader2 className="size-3.5 animate-spin text-[#0B462B]" />
                  <span>আরও লোড হচ্ছে...</span>
                </div>
              )}
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
