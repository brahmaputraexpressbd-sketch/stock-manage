import { useRef, useEffect, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { productQueryKey, productsQueryKey, type Product } from "@/lib/products";
import { type Variant } from "@/lib/catalog";
import { recordActivity } from "@/lib/activity-log";
import { useAuthSession } from "@/lib/auth-session";

type PendingBatch = {
  productId: string;
  productName: string;
  variantKey: string;
  variantLabel: string;
  stockField: "stock" | "stock_no_kol";
  initialStock: number;
  currentStock: number;
  timeoutId: ReturnType<typeof setTimeout>;
};

const DEBOUNCE_DELAY_MS = 2000; // 2 seconds debounce window after the last click

export function useDebouncedStock() {
  const qc = useQueryClient();
  const { userName } = useAuthSession();
  const pendingRef = useRef<Map<string, PendingBatch>>(new Map());

  // Function to commit the accumulated stock change to Supabase and log it
  const commitBatch = useCallback(
    async (batchKey: string) => {
      const batch = pendingRef.current.get(batchKey);
      if (!batch) return;
      pendingRef.current.delete(batchKey);

      const {
        productId,
        productName,
        variantLabel,
        stockField,
        initialStock,
        currentStock,
      } = batch;

      const netDelta = currentStock - initialStock;
      if (netDelta === 0) return; // Nothing changed

      try {
        const updatePayload = { [stockField]: currentStock };
        const { error } = await supabase
          .from("products")
          .update(updatePayload)
          .eq("id", productId);

        if (error) throw error;

        // Log the batch activity once
        const currentUser = userName || "Admin";
        if (netDelta > 0) {
          await recordActivity(
            `${currentUser} increased stock of ${productName} (${variantLabel}) (${initialStock} + ${netDelta} = ${currentStock})`,
          );
        } else {
          await recordActivity(
            `${currentUser} decreased stock of ${productName} (${variantLabel}) (${initialStock} - ${Math.abs(netDelta)} = ${currentStock})`,
          );
        }

        // Invalidate queries to sync latest data
        qc.invalidateQueries({ queryKey: productsQueryKey });
        qc.invalidateQueries({ queryKey: productQueryKey(productId) });
      } catch (err) {
        console.error("Failed to commit stock batch:", err);
        toast.error("স্টক আপডেট করা যায়নি");
        // Revert cache to initial stock on failure
        qc.setQueryData<Product[]>(productsQueryKey, (old) =>
          old?.map((x) =>
            x.id === productId ? { ...x, [stockField]: initialStock } : x,
          ),
        );
        qc.setQueryData<Product | null>(productQueryKey(productId), (old) =>
          old ? { ...old, [stockField]: initialStock } : old,
        );
      }
    },
    [qc, userName],
  );

  // Triggered on every click (+ or -)
  const stepStock = useCallback(
    (p: Product, v: Variant, delta: number) => {
      const batchKey = `${p.id}:${v.key}`;
      const existing = pendingRef.current.get(batchKey);

      let initialStock = v.stock;
      let currentStock = v.stock;

      if (existing) {
        clearTimeout(existing.timeoutId);
        initialStock = existing.initialStock;
        currentStock = existing.currentStock;
      }

      const nextStock = Math.max(0, currentStock + delta);

      // Optimistically update React Query cache immediately for zero-delay UI response
      qc.setQueryData<Product[]>(productsQueryKey, (old) =>
        old?.map((x) =>
          x.id === p.id ? { ...x, [v.stockField]: nextStock } : x,
        ),
      );
      qc.setQueryData<Product | null>(productQueryKey(p.id), (old) =>
        old ? { ...old, [v.stockField]: nextStock } : old,
      );

      // Schedule debounced commit
      const timeoutId = setTimeout(() => {
        commitBatch(batchKey);
      }, DEBOUNCE_DELAY_MS);

      pendingRef.current.set(batchKey, {
        productId: p.id,
        productName: p.name,
        variantKey: v.key,
        variantLabel: v.label,
        stockField: v.stockField,
        initialStock,
        currentStock: nextStock,
        timeoutId,
      });
    },
    [qc, commitBatch],
  );

  // Flush any pending stock changes when component unmounts or tab closes
  useEffect(() => {
    const handleBeforeUnload = () => {
      pendingRef.current.forEach((batch, key) => {
        clearTimeout(batch.timeoutId);
        commitBatch(key);
      });
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      // Flush on unmount
      pendingRef.current.forEach((batch, key) => {
        clearTimeout(batch.timeoutId);
        commitBatch(key);
      });
    };
  }, [commitBatch]);

  return { stepStock };
}
