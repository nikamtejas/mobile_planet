'use client';

import { useState } from 'react';
import { ProductThumb } from '@/components/product/product-thumb';
import { cn } from '@/lib/utils';
import type { ProductImage } from '@mobile-planet/types';

export function Gallery({ title, images }: { title: string; images: ProductImage[] }) {
  const [active, setActive] = useState(0);
  const current = images[active];
  return (
    <div className="space-y-3">
      <div className="relative aspect-square overflow-hidden rounded-xl border border-border bg-card">
        <ProductThumb
          title={title}
          imageUrl={current?.url}
          className="h-full w-full"
          sizes="(max-width: 1024px) 100vw, 40vw"
          priority
        />
      </div>
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto">
          {images.map((img, i) => (
            <button
              key={img.url}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`View image ${i + 1}`}
              className={cn(
                'relative h-16 w-16 shrink-0 cursor-pointer overflow-hidden rounded-md border',
                i === active ? 'border-primary' : 'border-border',
              )}
            >
              <ProductThumb title={title} imageUrl={img.url} className="h-full w-full" sizes="64px" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
