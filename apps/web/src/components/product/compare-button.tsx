'use client';

import { GitCompareArrows } from 'lucide-react';
import { useStore } from '@/providers/store';
import { Button } from '@/components/ui/button';
import type { ProductCardDto } from '@mobile-planet/types';

export function CompareButton({ product }: { product: ProductCardDto }) {
  const { isCompared, toggleCompare, hydrated } = useStore();
  const active = hydrated && isCompared(product.slug);
  return (
    <Button
      type="button"
      variant={active ? 'secondary' : 'outline'}
      size="md"
      aria-pressed={active}
      onClick={() => toggleCompare(product)}
    >
      <GitCompareArrows className="h-4 w-4" aria-hidden />
      {active ? 'Added to compare' : 'Compare'}
    </Button>
  );
}
