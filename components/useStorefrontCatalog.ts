"use client";

import { useEffect, useState } from "react";
import { readStorefrontProducts, type CatalogPayload, type PublicCategory, type PriceHistoryRow, type StorefrontProduct } from "@/lib/storefrontCatalog";

export function useStorefrontCatalog({ history = false, historyProduct = "", refreshMs = 0 } = {}) {
  const [catalog, setCatalog] = useState<{ items: StorefrontProduct[]; categories: PublicCategory[]; rows: PriceHistoryRow[]; loading: boolean; error: boolean }>({
    items: [], categories: [], rows: [], loading: true, error: false,
  });

  useEffect(() => {
    const controller = new AbortController();
    const query = historyProduct ? `?historyProduct=${encodeURIComponent(historyProduct)}` : history ? "?history=90" : "";
    let inFlight = false;
    const refresh = async () => {
      if (inFlight || controller.signal.aborted) return;
      inFlight = true;
      try {
        const response = await fetch(`/api/catalog${query}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Catalog unavailable");
        const data: CatalogPayload = await response.json();
        if (!controller.signal.aborted) {
          setCatalog({ items: readStorefrontProducts(data.products), categories: data.categories ?? [], rows: data.history ?? [], loading: false, error: false });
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
  }, [history, historyProduct, refreshMs]);

  return catalog;
}
