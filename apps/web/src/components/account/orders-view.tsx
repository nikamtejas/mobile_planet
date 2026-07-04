'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Store, Truck } from 'lucide-react';
import { useAuth } from '@/providers/auth';
import { orderApi } from '@/lib/client-api';
import { buttonVariants } from '@/components/ui/button';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { OrderDto } from '@mobile-planet/types';

const fmtDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

const fmtDay = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

/** One friendly status line per card — the same promise language Amazon uses
 *  ("Arriving by …", "Out for delivery", "Delivered …") instead of raw states. */
function statusLine(o: OrderDto): { text: string; done?: boolean; alert?: boolean } {
  if (o.status === 'cancelled') return { text: 'Cancelled', alert: true };
  if (o.fulfilment?.mode === 'pickup') {
    const store = o.fulfilment.storeName ?? 'the store';
    if (o.status === 'delivered') return { text: `Picked up from ${store}`, done: true };
    if (o.status === 'shipped') return { text: `Ready for pickup at ${store}` };
    return { text: `Store pickup · ${store}` };
  }
  const sh = o.shipment;
  if (o.status === 'delivered') {
    const at = sh?.deliveredAt ?? [...o.timeline].reverse().find((t) => t.status === 'delivered')?.at;
    return { text: at ? `Delivered ${fmtDay(at)}` : 'Delivered', done: true };
  }
  if (sh?.status === 'out_for_delivery') return { text: 'Out for delivery' };
  const eta = sh?.expectedAt ?? o.promisedAt;
  if (eta) return { text: `Arriving by ${fmtDay(eta)}` };
  if (o.paymentMethod === 'razorpay' && o.paymentStatus === 'pending')
    return { text: 'Awaiting payment' };
  const labels: Partial<Record<OrderDto['status'], string>> = {
    created: 'Order placed',
    confirmed: 'Order confirmed',
    packed: 'Packed',
    shipped: 'Shipped',
  };
  return { text: labels[o.status] ?? o.status };
}

function OrderCard({ o }: { o: OrderDto }) {
  const line = statusLine(o);
  const isPickup = o.fulfilment?.mode === 'pickup';
  const active = !['delivered', 'cancelled'].includes(o.status);
  const returnable = o.status === 'delivered' && o.paymentStatus === 'paid' && !o.returnRequest;
  return (
    <li className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
        <span>Ordered {fmtDate(o.createdAt)}</span>
        <span className="font-mono">{o.orderNo}</span>
      </div>

      <div className="space-y-3 p-4">
        <p
          className={cn(
            'flex items-center gap-2 text-sm font-semibold',
            line.alert ? 'text-destructive' : line.done ? 'text-primary' : 'text-foreground',
          )}
        >
          {line.done ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
          ) : isPickup ? (
            <Store className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          ) : (
            <Truck className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          )}
          {line.text}
        </p>

        <ul className="space-y-2">
          {o.items.map((it) => (
            <li key={it.sku} className="flex items-start justify-between gap-4 text-sm">
              <div>
                <p className="font-medium">{it.title}</p>
                <p className="text-xs text-muted-foreground">
                  {it.color} · {it.ramGb}GB/{it.storageGb}GB
                  {it.qty > 1 ? ` · Qty ${it.qty}` : ''}
                </p>
              </div>
              <p className="shrink-0 font-medium tabular-nums">{formatInr(it.lineTotal)}</p>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <p className="text-sm">
            <span className="text-muted-foreground">Total </span>
            <span className="font-semibold tabular-nums">{formatInr(o.totals.total)}</span>
          </p>
          <div className="flex gap-2">
            {returnable && (
              <Link
                href={`/order/${o.id}`}
                className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
              >
                Return or refund
              </Link>
            )}
            <Link
              href={`/order/${o.id}`}
              className={cn(buttonVariants({ variant: active ? 'primary' : 'outline', size: 'sm' }))}
            >
              {active ? 'Track order' : 'View order'}
            </Link>
          </div>
        </div>
      </div>
    </li>
  );
}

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
        <ul className="space-y-4">
          {orders.map((o) => (
            <OrderCard key={o.id} o={o} />
          ))}
        </ul>
      )}
    </main>
  );
}
