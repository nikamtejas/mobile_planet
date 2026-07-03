'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, FileText } from 'lucide-react';
import { ordersAdminApi, getToken } from '@/lib/client-api';
import { RefundRecords, ReturnAdminPanel } from '@/components/admin/refund-widgets';
import { OrderSummary } from '@/components/checkout/order-summary';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { OrderDto, OrderStatus, PaginationMeta } from '@mobile-planet/types';

const inputCls =
  'h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';
const ORDER_STATUSES: OrderStatus[] = ['created', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];

function payBadge(s: string) {
  const variant =
    s === 'paid' ? 'success' : s === 'refunded' ? 'accent' : s === 'failed' ? 'destructive' : 'default';
  return <Badge variant={variant}>{s}</Badge>;
}

async function openInvoice(id: string) {
  const res = await fetch(ordersAdminApi.invoiceUrl(id), {
    headers: { authorization: `Bearer ${getToken() ?? ''}` },
  });
  if (!res.ok) {
    alert('Invoice not available yet');
    return;
  }
  const blob = await res.blob();
  window.open(URL.createObjectURL(blob), '_blank', 'noopener');
}

function OrderRow({ order, onChanged }: { order: OrderDto; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [refundAmt, setRefundAmt] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const updateStatus = async () => {
    setBusy(true);
    setErr(null);
    try {
      await ordersAdminApi.updateStatus(order.id, status);
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const markPaid = async () => {
    setBusy(true);
    setErr(null);
    try {
      await ordersAdminApi.markPaid(order.id);
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const refund = async () => {
    if (!confirm(`Issue refund for ${order.orderNo}?`)) return;
    setBusy(true);
    setErr(null);
    try {
      await ordersAdminApi.refund(order.id, {
        ...(refundAmt ? { amount: Number(refundAmt) * 100 } : {}),
        ...(refundReason ? { reason: refundReason } : {}),
      });
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Refund failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center gap-2 p-3">
        <button type="button" onClick={() => setOpen((o) => !o)} className="text-muted-foreground" aria-label="Toggle">
          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-sm font-semibold">{order.orderNo}</p>
          <p className="text-xs text-muted-foreground">
            {order.customer?.name || order.customer?.mobile || 'customer'} ·{' '}
            {new Date(order.createdAt).toLocaleDateString()}
          </p>
        </div>
        <span className="text-sm font-semibold">{formatInr(order.totals.total)}</span>
        <span className="text-xs uppercase text-muted-foreground">{order.paymentMethod}</span>
        {order.fulfilment?.mode === 'pickup' && <Badge variant="accent">pickup</Badge>}
        {payBadge(order.paymentStatus)}
        <Badge variant="outline">{order.status}</Badge>
        {order.refund && order.refund.status !== 'none' && (
          <Badge variant="accent">refunded {formatInr(order.refund.amount)}</Badge>
        )}
        {order.returnRequest?.status === 'requested' && (
          <Badge variant="destructive">return requested</Badge>
        )}
      </div>

      {open && (
        <div className="space-y-3 border-t border-border p-3 text-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Items</p>
              <ul className="space-y-0.5">
                {order.items.map((it) => (
                  <li key={it.sku} className="flex justify-between gap-2">
                    <span className="truncate">{it.title} ×{it.qty}</span>
                    <span className="shrink-0 text-muted-foreground">{formatInr(it.lineTotal)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">
                {order.fulfilment?.mode === 'pickup' ? 'Pickup at' : 'Ship to'}
              </p>
              {order.fulfilment?.mode === 'pickup' && (
                <p className="font-medium">
                  {order.fulfilment.storeName}
                  {order.fulfilment.slot ? ` · ${order.fulfilment.slot}` : ''}
                </p>
              )}
              <p className="text-muted-foreground">
                {order.address.name}, {order.address.phone}
                <br />
                {order.address.line1}
                {order.address.line2 ? `, ${order.address.line2}` : ''}
                <br />
                {order.address.city}, {order.address.state} {order.address.pincode}
              </p>
            </div>
          </div>

          <div className="max-w-xs">
            <OrderSummary totals={order.totals} />
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <select className={cn(inputCls, 'cursor-pointer')} value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)}>
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <Button type="button" size="sm" onClick={updateStatus} disabled={busy}>Update status</Button>
            {order.paymentMethod === 'cod' && order.paymentStatus === 'pending' && (
              <Button type="button" size="sm" variant="outline" onClick={markPaid} disabled={busy}>
                Mark COD paid
              </Button>
            )}
            <button
              type="button"
              onClick={() => void openInvoice(order.id)}
              className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
            >
              <FileText className="h-3.5 w-3.5" /> Invoice
            </button>
          </div>

          <ReturnAdminPanel order={order} onChanged={onChanged} />
          <RefundRecords order={order} onChanged={onChanged} />

          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-2">
            <span className="text-xs font-semibold uppercase text-muted-foreground">Refund</span>
            <input className={cn(inputCls, 'w-28')} inputMode="numeric" placeholder="₹ (blank=full)" value={refundAmt} onChange={(e) => setRefundAmt(e.target.value.replace(/\D/g, ''))} />
            <input className={cn(inputCls, 'w-48')} placeholder="Reason" value={refundReason} onChange={(e) => setRefundReason(e.target.value)} />
            <Button type="button" size="sm" variant="destructive" onClick={refund} disabled={busy || order.refund?.status === 'full'}>
              Issue refund
            </Button>
            <span className="text-xs text-muted-foreground">
              {order.paymentMethod === 'razorpay' ? 'via Razorpay refund API' : 'manual (COD)'}
            </span>
          </div>
          {err && <p className="text-xs text-destructive">{err}</p>}
        </div>
      )}
    </li>
  );
}

export function OrdersAdminView() {
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    ordersAdminApi
      .list({ page, ...(status ? { status } : {}), ...(paymentStatus ? { paymentStatus } : {}), ...(q ? { q } : {}) })
      .then((r) => {
        setOrders(r.data);
        setMeta(r.meta);
      })
      .finally(() => setLoading(false));
  }, [page, status, paymentStatus, q]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">Orders</h1>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <input className={cn(inputCls, 'w-44')} placeholder="Order no…" value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} />
        <select className={cn(inputCls, 'cursor-pointer')} value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}>
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((s) => (<option key={s} value={s}>{s}</option>))}
        </select>
        <select className={cn(inputCls, 'cursor-pointer')} value={paymentStatus} onChange={(e) => { setPage(1); setPaymentStatus(e.target.value); }}>
          <option value="">Any payment</option>
          {['pending', 'paid', 'failed', 'refunded'].map((s) => (<option key={s} value={s}>{s}</option>))}
        </select>
      </div>

      {loading ? (
        <p className="py-8 text-center text-muted-foreground">Loading…</p>
      ) : orders.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">No orders match.</p>
      ) : (
        <ul className="space-y-2">
          {orders.map((o) => (
            <OrderRow key={o.id} order={o} onChanged={load} />
          ))}
        </ul>
      )}

      {meta && meta.total > 0 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <Button type="button" size="sm" variant="outline" disabled={!meta.hasPrev} onClick={() => setPage((p) => p - 1)}>Prev</Button>
          <span className="text-muted-foreground">Page {meta.page} / {meta.totalPages}</span>
          <Button type="button" size="sm" variant="outline" disabled={!meta.hasNext} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
