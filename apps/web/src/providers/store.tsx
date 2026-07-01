'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { ProductCardDto } from '@mobile-planet/types';

const COMPARE_MAX = 4;

interface StoreState {
  wishlist: ProductCardDto[];
  compare: ProductCardDto[];
  hydrated: boolean;
  toggleWishlist: (p: ProductCardDto) => void;
  toggleCompare: (p: ProductCardDto) => void;
  removeCompare: (slug: string) => void;
  isWishlisted: (slug: string) => boolean;
  isCompared: (slug: string) => boolean;
}

const StoreContext = createContext<StoreState | null>(null);

function load(key: string): ProductCardDto[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as ProductCardDto[]) : [];
  } catch {
    return [];
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [wishlist, setWishlist] = useState<ProductCardDto[]>([]);
  const [compare, setCompare] = useState<ProductCardDto[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setWishlist(load('mp_wishlist'));
    setCompare(load('mp_compare'));
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem('mp_wishlist', JSON.stringify(wishlist));
    } catch {
      /* storage unavailable — ignore */
    }
  }, [wishlist, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem('mp_compare', JSON.stringify(compare));
    } catch {
      /* storage unavailable — ignore */
    }
  }, [compare, hydrated]);

  const toggleWishlist = useCallback((p: ProductCardDto) => {
    setWishlist((cur) =>
      cur.some((x) => x.slug === p.slug) ? cur.filter((x) => x.slug !== p.slug) : [p, ...cur],
    );
  }, []);

  const toggleCompare = useCallback((p: ProductCardDto) => {
    setCompare((cur) => {
      if (cur.some((x) => x.slug === p.slug)) return cur.filter((x) => x.slug !== p.slug);
      if (cur.length >= COMPARE_MAX) return cur;
      return [...cur, p];
    });
  }, []);

  const removeCompare = useCallback(
    (slug: string) => setCompare((cur) => cur.filter((x) => x.slug !== slug)),
    [],
  );

  const isWishlisted = useCallback((slug: string) => wishlist.some((x) => x.slug === slug), [wishlist]);
  const isCompared = useCallback((slug: string) => compare.some((x) => x.slug === slug), [compare]);

  return (
    <StoreContext.Provider
      value={{
        wishlist,
        compare,
        hydrated,
        toggleWishlist,
        toggleCompare,
        removeCompare,
        isWishlisted,
        isCompared,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreState {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within <StoreProvider>');
  return ctx;
}

export { COMPARE_MAX };
