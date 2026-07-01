'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/auth';
import { orderApi } from '@/lib/client-api';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { OrderDto } from '@mobile-planet/types';

export function OrdersView() {
  const { isAuthed, hydrated, user, logout } = useAuth();
  const router = useRouter();
  const [orders, setOrders] = useState<OrderDto[]>([]);

  useEffect(() => {
    if (hydrated && !isAuthed) router.replace('/login?next=/account/orders');
  }, [hydrated, isAuthed, router]);

  useEffect(() => {
    if (isAuthed) void orderApi.list().then((r) => setOrders(r.data));
  }, [isAuthed]);

  if (!hydrated || !isAuthed) {
    return <main className="container mx-auto px-4 py-16 text-muted-foreground">Loading…</main>;
  }

  return (
    <main id="main" className="container mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold">Your orders</h1>
          {user?.mobile && <p className="text-sm text-muted-foreground">{user.mobile}</p>}
        </div>
        <button
          type="button"
          onClick={() => {
            logout();
            router.push('/');
          }}
          className="cursor-pointer text-sm text-muted-foreground hover:text-foreground"
        >
          Log out
        </button>
      </div>

      {orders.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <p className="text-muted-foreground">No orders yet.</p>
          <Link href="/search" className={cn(buttonVariants({ variant: 'primary' }))}>
            Start shopping
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {orders.map((o) => (
            <li key={o.id}>
              <Link
                href={`/order/${o.id}`}
                className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-4 transition-shadow hover:shadow-ds-md"
              >
                <div>
                  <p className="font-semibold">{o.orderNo}</p>
                  <p className="text-sm text-muted-foreground">
                    {new Date(o.createdAt).toLocaleDateString('en-IN')} · {o.items.length} item(s)
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold tabular-nums">{formatInr(o.totals.total)}</p>
                  <Badge variant={o.paymentStatus === 'paid' ? 'success' : 'outline'}>
                    {o.status}
                  </Badge>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
