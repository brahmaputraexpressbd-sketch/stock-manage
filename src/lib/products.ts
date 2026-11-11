import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

import { resizeImage } from "@/lib/image-resize";

export const BUCKET = "product-images";
export { LOW_STOCK_LIMIT, stockStatus, type StockStatus } from "@/lib/catalog";

export type ProductRow = Tables<"products">;
// image_url column stores the storage path; imageSrc is a signed, viewable link.
export type Product = ProductRow & { imageSrc: string | null };

export const productsQueryKey = ["products"] as const;

export async function fetchProducts(): Promise<Product[]> {
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  const rows = data ?? [];
  const paths = rows.map((r) => r.image_url).filter((p): p is string => !!p);
  const urlByPath = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await supabase.storage
      .from(BUCKET)
      .createSignedUrls(paths, 60 * 60 * 24);
    signed?.forEach((s) => {
      if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl);
    });
  }
  return rows.map((r) => ({
    ...r,
    imageSrc: r.image_url ? (urlByPath.get(r.image_url) ?? null) : null,
  }));
}

export const productQueryKey = (id: string) => ["products", id] as const;

export async function fetchProduct(id: string): Promise<Product | null> {
  const { data, error } = await supabase.from("products").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  let imageSrc: string | null = null;
  if (data.image_url) {
    const { data: signed } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(data.image_url, 60 * 60 * 24);
    imageSrc = signed?.signedUrl ?? null;
  }
  return { ...data, imageSrc };
}

/** Resizes the photo in the browser, then uploads it. Returns the storage path. */
export async function uploadProductImage(original: File): Promise<string> {
  const file = await resizeImage(original);
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false, cacheControl: "31536000" });
  if (error) throw error;
  return path;
}

export async function removeProductImage(path: string | null) {
  if (!path) return;
  await supabase.storage.from(BUCKET).remove([path]);
}

const bnNumber = new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 2 });
export const formatNumber = (n: number) => bnNumber.format(n);
export const formatTaka = (n: number) => `৳ ${bnNumber.format(n)}`;
