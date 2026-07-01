'use client';

import Link from 'next/link';
import { GitCompareArrows, X } from 'lucide-react';
import { useStore } from '@/providers/store';

export function CompareBar() {
  const { compare, removeCompare, hydrated } = useStore();
  if (!hydrated || compare.length === 0) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur">
      <div className="container mx-auto flex items-center gap-3 px-4 py-3">
        <span className="shrink-0 text-sm font-semibold">Compare ({compare.length})</span>
        <div className="flex flex-1 gap-2 overflow-x-auto">
          {compare.map((p) => (
            <span
              key={p.slug}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-muted px-3 py-1 text-xs"
            >
              {p.title}
              <button
                type="button"
                onClick={() => removeCompare(p.slug)}
                aria-label={`Remove ${p.title} from compare`}
                className="cursor-pointer text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" aria-hidden />
              </button>
            </span>
          ))}
        </div>
        <Link
          href="/compare"
          className="inline-flex h-9 shrink-0 items-center gap-2 rounded-md bg-accent px-4 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent/90"
        >
          <GitCompareArrows className="h-4 w-4" aria-hidden />
          Compare
        </Link>
      </div>
    </div>
  );
}
