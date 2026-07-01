'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Star } from 'lucide-react';
import { useAuth } from '@/providers/auth';
import { reviewsAdminApi } from '@/lib/client-api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { ReviewDto } from '@mobile-planet/types';

export function ReviewsAdminView() {
  const { user, hydrated } = useAuth();
  const router = useRouter();
  const isAdmin = Boolean(user && (user.roles.includes('admin') || user.roles.includes('staff')));

  const [status, setStatus] = useState('pending');
  const [items, setItems] = useState<ReviewDto[]>([]);

  const load = useCallback(
    () => reviewsAdminApi.queue(status || undefined).then((r) => setItems(r.data)),
    [status],
  );

  useEffect(() => {
    if (hydrated && !isAdmin) router.replace('/login?next=/admin/reviews');
  }, [hydrated, isAdmin, router]);
  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  const moderate = async (id: string, s: 'approved' | 'rejected') => {
    await reviewsAdminApi.moderate(id, s);
    await load();
  };

  if (!hydrated || !isAdmin) {
    return <main className="container mx-auto px-4 py-16 text-muted-foreground">Loading…</main>;
  }

  return (
    <main id="main" className="container mx-auto max-w-3xl px-4 py-8">
      <div className="mb-4 flex items-center gap-4">
        <h1 className="text-2xl font-extrabold">Review moderation</h1>
        <Link href="/admin/buyback" className="text-sm text-accent hover:underline">
          → Buyback admin
        </Link>
      </div>

      <div className="mb-4 flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Filter</span>
        <select
          className="h-9 cursor-pointer rounded-md border border-input bg-background px-2 text-sm"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {['pending', 'approved', 'rejected', ''].map((s) => (
            <option key={s || 'all'} value={s}>
              {s || 'all'}
            </option>
          ))}
        </select>
      </div>

      {items.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">No reviews.</p>
      ) : (
        <ul className="space-y-3">
          {items.map((r) => (
            <li key={r.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <div className="flex" aria-hidden>
                      {[0, 1, 2, 3, 4].map((i) => (
                        <Star
                          key={i}
                          className={cn(
                            'h-4 w-4',
                            i < r.rating ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground/40',
                          )}
                        />
                      ))}
                    </div>
                    <span className="text-sm font-semibold">{r.author}</span>
                    <span className="text-xs text-muted-foreground">· {r.productSlug}</span>
                  </div>
                  {r.title && <p className="mt-1 font-medium">{r.title}</p>}
                  <p className="mt-1 text-sm text-muted-foreground">{r.body}</p>
                </div>
                <Badge variant="outline">{r.status}</Badge>
              </div>
              {r.status === 'pending' && (
                <div className="mt-3 flex gap-2">
                  <Button type="button" size="sm" onClick={() => void moderate(r.id, 'approved')}>
                    Approve
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => void moderate(r.id, 'rejected')}>
                    Reject
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
