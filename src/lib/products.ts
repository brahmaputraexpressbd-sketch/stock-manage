import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

import { resizeImage, THUMB_IMAGE_SIDE } from "@/lib/image-resize";

export const BUCKET = "product-images";
export { LOW_STOCK_LIMIT, stockStatus, type StockStatus } from "@/lib/catalog";

export type ProductRow = Tables<"products">;
// image_url column stores the storage path; imageSrc / thumbSrc are signed, viewable links.
export type Product = ProductRow & { imageSrc: string | null; thumbSrc: string | null };

export const productsQueryKey = ["products"] as const;

const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24;
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const NEGATIVE_CACHE_TTL_MS = 5 * 60 * 1000;
const SIGN_BATCH_SIZE = 60;
const CACHE_STORAGE_KEY = `signed-urls:${import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "default"}`;

type CacheEntry = { url: string | null; expiresAt: number };
const memoryCache = new Map<string, CacheEntry>();
let storageHydrated = false;

export const thumbPath = (path: string) => (path.startsWith("thumbs/") ? path : `thumbs/${path}`);

function hydrateCache() {
  if (storageHydrated || typeof window === "undefined") return;
  storageHydrated = true;
  try {
    const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CacheEntry>;
    const now = Date.now();
    for (const [key, entry] of Object.entries(parsed)) {
      if (entry && typeof entry.url === "string" && entry.expiresAt > now) {
        memoryCache.set(key, entry);
      }
    }
  } catch {
    // Ignore corrupt or blocked localStorage.
  }
}

function persistCache() {
  if (typeof window === "undefined") return;
  try {
    const now = Date.now();
    const out: Record<string, CacheEntry> = {};
    for (const [key, entry] of memoryCache.entries()) {
      if (entry.url && entry.expiresAt > now) out[key] = entry;
    }
    window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(out));
  } catch {
    // Ignore storage quota errors.
  }
}

function evictCache(paths: string[]) {
  hydrateCache();
  let changed = false;
  for (const p of paths) {
    if (memoryCache.delete(p)) changed = true;
  }
  if (changed) persistCache();
}

async function resolveSignedUrls(paths: string[]): Promise<Map<string, string>> {
  hydrateCache();
  const result = new Map<string, string>();
  const unique = [...new Set(paths.filter(Boolean))];
  const missing: string[] = [];
  const now = Date.now();

  for (const p of unique) {
    const cached = memoryCache.get(p);
    if (cached && cached.expiresAt > now) {
      if (cached.url) result.set(p, cached.url);
    } else {
      missing.push(p);
    }
  }

  if (missing.length > 0) {
    const batches: string[][] = [];
    for (let i = 0; i < missing.length; i += SIGN_BATCH_SIZE) {
      batches.push(missing.slice(i, i + SIGN_BATCH_SIZE));
    }
    const responses = await Promise.all(
      batches.map((batch) =>
        supabase.storage.from(BUCKET).createSignedUrls(batch, SIGNED_URL_TTL_SECONDS),
      ),
    );
    const expiresAt = Date.now() + CACHE_TTL_MS;
    const negExpiresAt = Date.now() + NEGATIVE_CACHE_TTL_MS;
    let addedPositive = false;

    for (const res of responses) {
      res.data?.forEach((s) => {
        if (!s.path) return;
        if (s.signedUrl) {
          memoryCache.set(s.path, { url: s.signedUrl, expiresAt });
          result.set(s.path, s.signedUrl);
          addedPositive = true;
        } else {
          memoryCache.set(s.path, { url: null, expiresAt: negExpiresAt });
        }
      });
    }
    if (addedPositive) persistCache();
  }

  return result;
}

export function getProductImageUrl(path: string | null): string | null {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const baseUrl = import.meta.env.VITE_SUPABASE_URL;
  if (!baseUrl) return null;
  return `${baseUrl}/storage/v1/object/public/${BUCKET}/${path}`;
}

/**
 * Resolves signed URLs (for private bucket paths) with public-URL fallback.
 */
export async function resolveProductImages<T extends { image_url: string | null }>(
  rows: T[],
): Promise<(T & { imageSrc: string | null; thumbSrc: string | null })[]> {
  const pathsToSign: string[] = [];
  for (const r of rows) {
    if (r.image_url && !r.image_url.startsWith("http://") && !r.image_url.startsWith("https://")) {
      pathsToSign.push(r.image_url, thumbPath(r.image_url));
    }
  }

  let signedMap = new Map<string, string>();
  if (pathsToSign.length > 0) {
    try {
      signedMap = await resolveSignedUrls(pathsToSign);
    } catch {
      // Fall back to getProductImageUrl below
    }
  }

  return rows.map((r) => {
    if (!r.image_url) return { ...r, imageSrc: null, thumbSrc: null };
    if (r.image_url.startsWith("http://") || r.image_url.startsWith("https://")) {
      return { ...r, imageSrc: r.image_url, thumbSrc: r.image_url };
    }
    const imageSrc = signedMap.get(r.image_url) ?? getProductImageUrl(r.image_url);
    const thumbSrc = signedMap.get(thumbPath(r.image_url)) ?? imageSrc;
    return { ...r, imageSrc, thumbSrc };
  });
}

export async function fetchProducts(): Promise<Product[]> {
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return resolveProductImages(data ?? []);
}

export type ProductWithDetails = Product & {
  category: Record<string, any> | null;
  variants: any[];
};

const SUPABASE_PAGE_SIZE = 1000;

/** Fetches all rows from a PostgREST query in 1,000-row batches to avoid silent truncation. */
export async function fetchAllBatched<T = any>(
  buildQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>,
  pageSize = SUPABASE_PAGE_SIZE,
): Promise<T[]> {
  const all: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await buildQuery(offset, offset + pageSize - 1);
    if (error) throw error;
    const chunk = data ?? [];
    all.push(...chunk);
    if (chunk.length < pageSize) break;
  }
  return all;
}

/**
 * Canonical fetcher for `productsQueryKey` so every route caches the exact same
 * shape (products + variants + category + signed URLs for the private bucket).
 */
export async function fetchProductsWithDetails(): Promise<ProductWithDetails[]> {
  const [rawProducts, allVariants, allCategories] = await Promise.all([
    fetchAllBatched<ProductRow>((from, to) =>
      (supabase as any)
        .from("products")
        .select("*")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, to),
    ),
    fetchAllBatched<any>((from, to) =>
      (supabase as any)
        .from("product_variants")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
    fetchAllBatched<any>((from, to) =>
      (supabase as any)
        .from("categories")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
  ]);

  const variantsByProduct = new Map<string, any[]>();
  for (const v of allVariants) {
    const list = variantsByProduct.get(v.product_id) ?? [];
    list.push(v);
    variantsByProduct.set(v.product_id, list);
  }

  const categoriesById = new Map<string, any>();
  for (const c of allCategories) {
    categoriesById.set(c.id, c);
  }

  const enriched = rawProducts.map((p) => ({
    ...p,
    variants: variantsByProduct.get(p.id) ?? [],
    category: (p as any).category_id ? (categoriesById.get((p as any).category_id) ?? null) : null,
  }));

  return resolveProductImages(enriched);
}

/**
 * Safely syncs product variants without wiping all existing variant UUIDs.
 * Updates existing rows by id, inserts new rows, and deletes only removed rows.
 */
export async function syncProductVariants(
  productId: string,
  variants: Array<{ id?: string; size_label: string; price: string | number; stock: string | number }>,
): Promise<void> {
  const { data: existingRows, error: fetchErr } = await (supabase as any)
    .from("product_variants")
    .select("id")
    .eq("product_id", productId);
  if (fetchErr) throw fetchErr;

  const existingIds = new Set<string>((existingRows ?? []).map((r: any) => String(r.id)));
  const keptIds = new Set<string>();
  const toInsert: any[] = [];
  const toUpdate: Array<{ id: string; payload: any }> = [];

  variants.forEach((v, i) => {
    const payload = {
      product_id: productId,
      size_label: v.size_label.trim() || `সাইজ ${i + 1}`,
      price: Math.max(0, Number(v.price) || 0),
      stock: Math.max(0, Number(v.stock) || 0),
      sort_order: i,
    };

    if (v.id && existingIds.has(v.id)) {
      keptIds.add(v.id);
      toUpdate.push({ id: v.id, payload });
    } else {
      toInsert.push(payload);
    }
  });

  const idsToDelete = [...existingIds].filter((id) => !keptIds.has(id));

  for (const { id, payload } of toUpdate) {
    const { error } = await (supabase as any)
      .from("product_variants")
      .update(payload)
      .eq("id", id);
    if (error) throw error;
  }

  if (toInsert.length > 0) {
    const { error } = await (supabase as any).from("product_variants").insert(toInsert);
    if (error) throw error;
  }

  if (idsToDelete.length > 0) {
    const { error } = await (supabase as any)
      .from("product_variants")
      .delete()
      .in("id", idsToDelete);
    if (error) throw error;
  }
}

/** Recalculates `products.stock` from the sum of its variants to keep stock totals consistent. */
export async function syncProductTotalStock(productId: string): Promise<void> {
  const { data: allVars, error: fetchErr } = await (supabase as any)
    .from("product_variants")
    .select("stock")
    .eq("product_id", productId);
  if (fetchErr) throw fetchErr;
  if (!allVars || allVars.length === 0) return;

  const totalVarStock = allVars.reduce((sum: number, v: any) => sum + Number(v.stock || 0), 0);
  const { error: updErr } = await (supabase as any)
    .from("products")
    .update({ stock: totalVarStock })
    .eq("id", productId);
  if (updErr) throw updErr;
}

export const productQueryKey = (id: string) => ["products", id] as const;

export async function fetchProduct(id: string): Promise<Product | null> {
  const { data, error } = await supabase.from("products").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [resolved] = await resolveProductImages([data]);
  return resolved;
}

export function safeUUID(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** Resizes the photo (and creates a lightweight thumbnail) in the browser, then uploads both. */
export async function uploadProductImage(original: File): Promise<string> {
  const [file, thumbFile] = await Promise.all([
    resizeImage(original),
    resizeImage(original, THUMB_IMAGE_SIDE, 0.78),
  ]);
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${safeUUID()}.${ext}`;
  const tPath = thumbPath(path);

  const [fullUpload] = await Promise.all([
    supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false, cacheControl: "31536000" }),
    supabase.storage
      .from(BUCKET)
      .upload(tPath, thumbFile, {
        contentType: thumbFile.type,
        upsert: true,
        cacheControl: "31536000",
      })
      .catch(() => null),
  ]);
  if (fullUpload.error) throw fullUpload.error;
  evictCache([path, tPath]);
  return path;
}

export async function removeProductImage(path: string | null) {
  if (!path) return;
  const targets = [path, thumbPath(path)];
  evictCache(targets);
  await supabase.storage.from(BUCKET).remove(targets);
}

export const storageQueryKey = ["storage-usage"] as const;
const SUPABASE_FREE_STORAGE_BYTES = 1024 * 1024 * 1024; // 1 GB

export type StorageUsage = {
  usedBytes: number;
  usedMB: number;
  limitMB: number;
  usedPercent: number;
  remainingMB: number;
  photoCount: number;
  fileCount: number;
};

async function listFolderFiles(prefix: string) {
  const files: { id: string | null; name: string; metadata?: { size?: number } | null }[] = [];
  const limit = 1000;
  for (let offset = 0; ; offset += limit) {
    const { data, error } = await supabase.storage.from(BUCKET).list(prefix, { limit, offset });
    if (error) throw error;
    if (!data || data.length === 0) break;
    // Subfolders (e.g. "thumbs") and placeholders have id === null; skip them.
    for (const item of data) {
      if (item.id && item.name !== ".emptyFolderPlaceholder") {
        files.push(item);
      }
    }
    if (data.length < limit) break;
  }
  return files;
}

/** Lists product images + thumbnails in the bucket and calculates Supabase Free storage usage. */
export async function fetchStorageUsage(): Promise<StorageUsage> {
  const [rootFiles, thumbFiles] = await Promise.all([
    listFolderFiles(""),
    listFolderFiles("thumbs"),
  ]);
  const allFiles = [...rootFiles, ...thumbFiles];
  const usedBytes = allFiles.reduce((sum, f) => sum + (f.metadata?.size ?? 0), 0);
  const limitMB = 1024;
  const usedMB = Math.round((usedBytes / (1024 * 1024)) * 10) / 10;
  const remainingMB = Math.max(0, Math.round((limitMB - usedMB) * 10) / 10);
  const usedPercent = Math.min(
    100,
    Math.round((usedBytes / SUPABASE_FREE_STORAGE_BYTES) * 1000) / 10,
  );
  return {
    usedBytes,
    usedMB,
    limitMB,
    usedPercent,
    remainingMB,
    photoCount: rootFiles.length,
    fileCount: allFiles.length,
  };
}

// Use en-BD locale so digits render as 1,2,3 (not ১,২,৩) while keeping ৳ symbol for currency.
const enNumber = new Intl.NumberFormat("en-BD", { maximumFractionDigits: 2 });
const enCurrency = new Intl.NumberFormat("en-BD", { maximumFractionDigits: 0 });
export const formatNumber = (n: number) => enNumber.format(n);
export const formatTaka = (n: number) => `৳\u00a0${enCurrency.format(n)}`;
