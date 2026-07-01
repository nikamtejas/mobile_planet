'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock, Download } from 'lucide-react';
import { apiBase, getToken, orderApi } from '@/lib/client-api';
import { OrderSummary } from '@/components/checkout/order-summary';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { OrderDto } from '@mobile-planet/types';

const STEPS = ['created', 'confirmed', 'packed', 'shipped', 'delivered'] as const;

export function OrderView({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<OrderDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<number | undefined>(undefined);

  const load = useCallback(async (): Promise<OrderDto | null> => {
    try {
      const { data } = await orderApi.get(orderId);
      setOrder(data);
      return data;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Order not found');
      return null;
    }
  }, [orderId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (order?.paymentMethod === 'razorpay' && order.paymentStatus === 'pending') {
      pollRef.current = window.setInterval(() => {
        void load().then((o) => {
          if (o && o.paymentStatus !== 'pending' && pollRef.current) clearInterval(pollRef.current);
        });
      }, 3000);
      return () => {
        if (pollRef.current) clearInterval(pollRef.current);
      };
    }
    return undefined;
  }, [order?.paymentMethod, order?.paymentStatus, load]);

  const downloadInvoice = async () => {
    const res = await fetch(`${apiBase}/api/orders/${orderId}/invoice`, {
      headers: { authorization: `Bearer ${getToken() ?? ''}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    window.open(URL.createObjectURL(blob), '_blank');
  };

  if (error) {
    return (
      <main className="container mx-auto flex flex-col items-center gap-4 px-4 py-20 text-center">
        <p className="text-muted-foreground">{error}</p>
        <Link href="/" className={cn(buttonVariants({ variant: 'primary' }))}>
          Home
        </Link>
      </main>
    );
  }
  if (!order) {
    return <main className="container mx-auto px-4 py-16 text-muted-foreground">Loading…</main>;
  }

  const paid = order.paymentStatus === 'paid';
  const awaiting = order.paymentMethod === 'razorpay' && order.paymentStatus === 'pending';
  const currentStep = STEPS.indexOf(order.status as (typeof STEPS)[number]);

  return (
    <main id="main" className="container mx-auto max-w-3xl px-4 py-8">
      <div className="flex items-center gap-3">
        {paid || order.paymentMethod === 'cod' ? (
          <CheckCircle2 className="h-8 w-8 text-primary" aria-hidden />
        ) : (
          <Clock className="h-8 w-8 text-muted-foreground" aria-hidden />
        )}
        <div>
          <h1 className="text-2xl font-extrabold">
            {awaiting ? 'Order placed — awaiting payment' : 'Order confirmed'}
          </h1>
          <p className="text-sm text-muted-foreground">Order {order.orderNo}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Badge variant={paid ? 'success' : order.paymentMethod === 'cod' ? 'primary' : 'default'}>
          Payment: {order.paymentMethod.toUpperCase()} · {order.paymentStatus}
        </Badge>
        <Badge variant="outline">Status: {order.status}</Badge>
      </div>

      {awaiting && (
        <p className="mt-4 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          Waiting for Razorpay to confirm the payment via server webhook. This page updates
          automatically.
        </p>
      )}

      {/* Tracking */}
      <ol className="mt-8 grid grid-cols-5 gap-2 text-center text-xs">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-col items-center gap-1">
            <span
              className={cn(
                'flex h-6 w-6 items-center justify-center rounded-full border text-[10px]',
                i <= currentStep
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border text-muted-foreground',
              )}
            >
              {i + 1}
            </span>
            <span className={cn('capitalize', i <= currentStep ? 'text-foreground' : 'text-muted-foreground')}>
              {s}
            </span>
          </li>
        ))}
      </ol>

      <div className="mt-8 grid gap-6 md:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-2 font-semibold">Items</h2>
            <ul className="space-y-2 text-sm">
              {order.items.map((it) => (
                <li key={it.sku} className="flex justify-between gap-4">
                  <span>
                    {it.title} <span className="text-muted-foreground">×{it.qty}</span>
                  </span>
                  <span className="tabular-nums">{formatInr(it.lineTotal)}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-xl border border-border bg-card p-4 text-sm">
            <h2 className="mb-2 font-semibold">Delivery address</h2>
            <p>
              {order.address.name} · {order.address.phone}
              <br />
              {order.address.line1}
              {order.address.line2 ? `, ${order.address.line2}` : ''}, {order.address.city},{' '}
              {order.address.state} - {order.address.pincode}
            </p>
          </section>
        </div>

        <div className="space-y-3">
          <OrderSummary totals={order.totals} />
          {order.invoiceUrl && (
            <button
              type="button"
              onClick={downloadInvoice}
              className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}
            >
              <Download className="h-4 w-4" aria-hidden />
              Download GST invoice
            </button>
          )}
          <Link href="/search" className={cn(buttonVariants({ variant: 'primary' }), 'w-full')}>
            Continue shopping
          </Link>
        </div>
      </div>
    </main>
  );
}
