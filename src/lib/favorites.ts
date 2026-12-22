import { useCallback, useEffect, useMemo, useState } from "react";

const FAVORITES_KEY = "brahmaputra_favorite_products";
const FAVORITES_EVENT = "brahmaputra:favorites-changed";

function readFavorites(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function writeFavorites(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids));
    window.dispatchEvent(new CustomEvent(FAVORITES_EVENT, { detail: ids }));
  } catch {
    // Ignore storage quota errors
  }
}

export function useFavorites() {
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => readFavorites());

  useEffect(() => {
    const onChanged = () => {
      setFavoriteIds(readFavorites());
    };
    window.addEventListener(FAVORITES_EVENT, onChanged);
    window.addEventListener("storage", onChanged);
    return () => {
      window.removeEventListener(FAVORITES_EVENT, onChanged);
      window.removeEventListener("storage", onChanged);
    };
  }, []);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const isFavorite = useCallback(
    (productId: string) => favoriteSet.has(productId),
    [favoriteSet],
  );

  const toggleFavorite = useCallback((productId: string) => {
    const current = readFavorites();
    const exists = current.includes(productId);
    const next = exists ? current.filter((id) => id !== productId) : [productId, ...current];
    writeFavorites(next);
    setFavoriteIds(next);
    return !exists;
  }, []);

  return {
    favoriteIds,
    favoriteCount: favoriteIds.length,
    isFavorite,
    toggleFavorite,
  };
}
