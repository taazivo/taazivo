"use client";

import { useEffect, useState } from "react";
import { readStorefrontProducts, type CatalogPayload, type PublicCategory, type PriceHistoryRow, type StorefrontProduct } from "@/lib/storefrontCatalog";

type CatalogState = { items: StorefrontProduct[]; categories: PublicCategory[]; rows: PriceHistoryRow[]; loading: boolean; error: boolean };
const catalogMemoryCache = new Map<string, { state: CatalogState; expiresAt: number }>();

export function useStorefrontCatalog({ history = false, historyProduct = "", refreshMs = 0 } = {}) {
  const query = historyProduct ? `?historyProduct=${encodeURIComponent(historyProduct)}` : history ? "?history=90" : "";
  const [catalog, setCatalog] = useState<CatalogState>(() => {
    const cached = catalogMemoryCache.get(query);
    if (cached && cached.expiresAt > Date.now()) return cached.state;
    // Show the current public catalog while product-specific history loads.
    const base = historyProduct && catalogMemoryCache.get("");
    if (base && base.expiresAt > Date.now() && base.state.items.some(item => item.id === historyProduct)) {
      return { ...base.state, rows: [], loading: true };
    }
    return { items: [], categories: [], rows: [], loading: true, error: false };
  });

  useEffect(() => {
    const controller = new AbortController();
    const cached = catalogMemoryCache.get(query);
    if (cached && cached.expiresAt > Date.now() && refreshMs === 0) {
      setCatalog(cached.state);
      return () => controller.abort();
    }
    let inFlight = false;
    const refresh = async () => {
      if (inFlight || controller.signal.aborted) return;
      inFlight = true;
      try {
        const response = await fetch(`/api/catalog${query}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Catalog unavailable");
        const data: CatalogPayload = await response.json();
        if (!controller.signal.aborted) {
          const nextState: CatalogState = {
            items: readStorefrontProducts(data.products),
            categories: data.categories ?? [],
            rows: data.history ?? [],
            loading: false,
            error: false,
          };
          const expiresAt = Date.now() + 30_000;
          if (historyProduct) {
            // Avoid holding a separate full catalog for every product visited.
            catalogMemoryCache.set("", { state: { ...nextState, rows: [] }, expiresAt });
          } else {
            catalogMemoryCache.set(query, { state: nextState, expiresAt });
          }
          setCatalog(nextState);
        }
      } catch {
        if (!controller.signal.aborted) setCatalog((current) => ({ ...current, error: true, loading: false }));
      } finally {
        inFlight = false;
      }
    };
    void refresh();
    const timer = refreshMs ? window.setInterval(() => { if (!document.hidden) void refresh(); }, refreshMs) : undefined;
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [query, refreshMs]);

  return catalog;
}
