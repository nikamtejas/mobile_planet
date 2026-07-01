'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { fetchTypeahead } from '@/lib/api';
import { formatInr } from '@/lib/format';
import type { ProductCardDto } from '@mobile-planet/types';

export function SearchBox() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<ProductCardDto[]>([]);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      void fetchTypeahead(q.trim(), ctrl.signal).then((r) => {
        setResults(r);
        setOpen(true);
      });
    }, 180);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    const onClick = (e: globalThis.MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (q.trim()) {
      router.push(`/search?q=${encodeURIComponent(q.trim())}`);
      setOpen(false);
    }
  };

  return (
    <div ref={boxRef} className="relative w-full">
      <form onSubmit={submit} role="search">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={() => {
              if (results.length) setOpen(true);
            }}
            type="search"
            placeholder="Search phones, brands…"
            aria-label="Search products"
            className="h-10 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </form>
      {open && results.length > 0 && (
        <ul className="absolute z-50 mt-2 max-h-96 w-full overflow-auto rounded-md border border-border bg-popover p-1 shadow-ds-lg">
          {results.map((r) => (
            <li key={r.id}>
              <Link
                href={`/products/${r.slug}`}
                onClick={() => setOpen(false)}
                className="flex items-center justify-between gap-3 rounded px-3 py-2 text-sm hover:bg-muted"
              >
                <span className="truncate">
                  <span className="text-muted-foreground">{r.brand} · </span>
                  {r.title}
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{formatInr(r.price)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
