'use client';

import { Heart } from 'lucide-react';
import { useStore } from '@/providers/store';
import { cn } from '@/lib/utils';
import type { ProductCardDto } from '@mobile-planet/types';

export function WishlistButton({
  product,
  className,
}: {
  product: ProductCardDto;
  className?: string;
}) {
  const { isWishlisted, toggleWishlist, hydrated } = useStore();
  const active = hydrated && isWishlisted(product.slug);
  return (
    <button
      type="button"
      aria-label={active ? 'Remove from wishlist' : 'Add to wishlist'}
      aria-pressed={active}
      onClick={() => toggleWishlist(product)}
      className={cn(
        'inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background/80 backdrop-blur transition-colors hover:bg-muted cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      <Heart className={cn('h-4 w-4', active && 'fill-destructive text-destructive')} aria-hidden />
    </button>
  );
}
