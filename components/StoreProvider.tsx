"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

type StoreState = {
  cart: Record<string, number>;
  wishlist: string[];
};
type StoreContextValue = StoreState & {
  cartCount: number;
  addToCart: (productId: string, quantity?: number, maximum?: number) => void;
  setQuantity: (productId: string, quantity: number) => void;
  removeCartItems: (keys: string[]) => void;
  toggleWishlist: (productId: string) => void;
};

const STORAGE_KEY = "taazivo-store-v1";
const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<StoreState>({ cart: {}, wishlist: [] });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setState(JSON.parse(saved) as StoreState);
    } catch { /* Ignore malformed browser storage and start with an empty store. */ }
    const sync = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      try { setState(JSON.parse(event.newValue) as StoreState); } catch { /* Ignore malformed updates. */ }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const update = useCallback((next: StoreState) => {
    setState(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* The cart still works for this tab. */ }
  }, []);
  const addToCart = useCallback((productId: string, quantity = 1, maximum = Infinity) => update({ ...state, cart: { ...state.cart, [productId]: Math.min(maximum, (state.cart[productId] ?? 0) + quantity) } }), [state, update]);
  const setQuantity = useCallback((productId: string, quantity: number) => {
    const cart = { ...state.cart };
    if (quantity <= 0) delete cart[productId]; else cart[productId] = quantity;
    update({ ...state, cart });
  }, [state, update]);
  const removeCartItems = useCallback((keys: string[]) => {
    const remove = new Set(keys);
    update({ ...state, cart: Object.fromEntries(Object.entries(state.cart).filter(([key]) => !remove.has(key))) });
  }, [state, update]);
  const toggleWishlist = useCallback((productId: string) => {
    const wishlist = state.wishlist.includes(productId) ? state.wishlist.filter(id => id !== productId) : [...state.wishlist, productId];
    update({ ...state, wishlist });
  }, [state, update]);

  const value = useMemo(() => ({ ...state, cartCount: Object.values(state.cart).reduce((sum, qty) => sum + qty, 0), addToCart, setQuantity, removeCartItems, toggleWishlist }), [state, addToCart, setQuantity, removeCartItems, toggleWishlist]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore must be used inside StoreProvider");
  return value;
}
