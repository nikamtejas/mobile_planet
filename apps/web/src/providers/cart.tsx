'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { CartDto } from '@mobile-planet/types';
import { cartApi } from '@/lib/client-api';
import { track } from '@/lib/analytics';
import { useAuth } from './auth';

interface CartState {
  cart: CartDto | null;
  count: number;
  refresh: () => Promise<void>;
  add: (sku: string, qty?: number) => Promise<void>;
  setQty: (sku: string, qty: number) => Promise<void>;
  remove: (sku: string) => Promise<void>;
  applyCoupon: (code: string) => Promise<void>;
  removeCoupon: () => Promise<void>;
}

const CartContext = createContext<CartState | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { isAuthed, hydrated } = useAuth();
  const [cart, setCart] = useState<CartDto | null>(null);

  const refresh = useCallback(async () => {
    try {
      setCart(await cartApi.get());
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Re-fetch after auth state settles (login merges the guest cart server-side).
  useEffect(() => {
    if (hydrated) void refresh();
  }, [isAuthed, hydrated, refresh]);

  const apply = useCallback((p: Promise<CartDto>) => p.then((c) => setCart(c)), []);

  const add = useCallback(
    (sku: string, qty = 1) =>
      apply(cartApi.add(sku, qty)).then(() => track('add_to_cart', { sku, qty })),
    [apply],
  );
  const setQty = useCallback((sku: string, qty: number) => apply(cartApi.setQty(sku, qty)), [apply]);
  const remove = useCallback((sku: string) => apply(cartApi.remove(sku)), [apply]);
  const applyCoupon = useCallback((code: string) => apply(cartApi.applyCoupon(code)), [apply]);
  const removeCoupon = useCallback(() => apply(cartApi.removeCoupon()), [apply]);

  return (
    <CartContext.Provider
      value={{ cart, count: cart?.count ?? 0, refresh, add, setQty, remove, applyCoupon, removeCoupon }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartState {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within <CartProvider>');
  return ctx;
}
