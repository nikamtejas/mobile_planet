'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/auth';
import { buybackApi } from '@/lib/client-api';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BuybackRequestDto, BuybackStatus } from '@mobile-planet/types';

function statusVariant(s: BuybackStatus) {
  if (['paid', 'adjusted', 'accepted'].includes(s)) return 'success' as const;
  if (['rejected', 'cancelled'].includes(s)) return 'destructive' as const;
  return 'outline' as const;
}

export function BuybackView() {
  const { isAuthed, hydrated } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<BuybackRequestDto[]>([]);

  const load = useCallback(() => buybackApi.list().then((r) => setItems(r.data)), []);

  useEffect(() => {
    if (hydrated && !isAuthed) router.replace('/login?next=/account/buyback');
  }, [hydrated, isAuthed, router]);
  useEffect(() => {
    if (isAuthed) void load();
  }, [isAuthed, load]);

  const respond = async (id: string, accept: boolean) => {
    await buybackApi.respond(id, accept);
    await load();
  };

  if (!hydrated || !isAuthed) {
    return <main className="container mx-auto px-4 py-16 text-muted-foreground">Loading…</main>;
  }

  return (
    <main id="main" className="container mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Your trade-ins</h1>
        <Link href="/buyback" className={cn(buttonVariants({ variant: 'primary', size: 'sm' }))}>
          New trade-in
        </Link>
      </div>

      {items.length === 0 ? (
        <p className="py-16 text-center text-muted-foreground">No trade-ins yet.</p>
      ) : (
        <ul className="space-y-3">
          {items.map((b) => {
            const amt = b.revisedQuote?.amount ?? b.quote.finalQuote;
            return (
              <li key={b.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {b.device.model} <span className="text-muted-foreground">· {b.device.variant}</span>
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {b.payout.mode === 'adjust' ? 'Adjust against new phone' : 'Cash payout'} ·{' '}
                      {b.fulfilment.mode === 'pickup' ? 'Home pickup' : 'Store drop-off'} · {b.fulfilment.slot}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold tabular-nums text-primary">{formatInr(amt)}</p>
                    <Badge variant={statusVariant(b.status)}>{b.status}</Badge>
                  </div>
                </div>

                {b.payout.mode === 'adjust' && !b.appliedToOrderId && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {['inspected', 'accepted'].includes(b.status)
                      ? 'Value confirmed — apply this credit at checkout on your next phone.'
                      : ['quoted', 'scheduled'].includes(b.status)
                        ? 'The credit unlocks at checkout after we collect and inspect your phone.'
                        : null}
                  </p>
                )}

                {b.status === 'revised' && b.revisedQuote && (
                  <div className="mt-3 rounded-md bg-muted px-3 py-2 text-sm">
                    <p>
                      Revised offer: <span className="font-semibold">{formatInr(b.revisedQuote.amount)}</span>
                      {b.revisedQuote.note ? ` — ${b.revisedQuote.note}` : ''}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <Button type="button" size="sm" onClick={() => void respond(b.id, true)}>
                        Accept
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => void respond(b.id, false)}>
                        Decline
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
