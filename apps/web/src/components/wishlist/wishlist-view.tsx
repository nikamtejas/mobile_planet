'use client';

import Link from 'next/link';
import { Heart } from 'lucide-react';
import { useStore } from '@/providers/store';
import { ProductGrid } from '@/components/product/product-grid';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function WishlistView() {
  const { wishlist, hydrated } = useStore();

  return (
    <main id="main" className="container mx-auto px-4 py-8">
      <h1 className="mb-6 text-2xl font-extrabold">Your wishlist</h1>
      {!hydrated ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : wishlist.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-20 text-center">
          <Heart className="h-10 w-10 text-muted-foreground/40" aria-hidden />
          <p className="text-muted-foreground">Your wishlist is empty.</p>
          <Link href="/search" className={cn(buttonVariants({ variant: 'primary' }))}>
            Browse phones
          </Link>
        </div>
      ) : (
        <ProductGrid products={wishlist} />
      )}
    </main>
  );
}
