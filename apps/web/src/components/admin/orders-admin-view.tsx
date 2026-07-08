'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, FileText } from 'lucide-react';
import { ordersAdminApi, getToken } from '@/lib/client-api';
import { RefundRecords, ReturnAdminPanel } from '@/components/admin/refund-widgets';
import { OrderSummary } from '@/components/checkout/order-summary';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatInr, orderItemsLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  OrderDto,
  OrderStatus,
  PaginationMeta,
  ShipmentDto,
  ShipmentUpdate,
} from '@mobile-planet/types';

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

const SHIPMENT_BADGE: Record<ShipmentDto['status'], 'accent' | 'primary' | 'success' | 'destructive'> = {
  booked: 'accent',
  picked_up: 'primary',
  in_transit: 'primary',
  out_for_delivery: 'primary',
  delivered: 'success',
  failed: 'destructive',
};

const shipLabel = (s: ShipmentDto['status']): string => s.replace(/_/g, ' ');

const fmtShipDate = (iso?: string): string | null =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : null;

/** Ops controls for the forward shipment: assign the delivery agent, move it
 *  through pickup/transit/out-for-delivery with a live location, and close it
 *  with the customer's handover OTP (or log a failed attempt). */
function ShipmentAdminPanel({ order, onChanged }: { order: OrderDto; onChanged: () => void }) {
  const sh = order.shipment;
  const [agentName, setAgentName] = useState(sh?.agentName ?? '');
  const [agentPhone, setAgentPhone] = useState(sh?.agentPhone ?? '');
  const [location, setLocation] = useState('');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!sh) return null;

  const active = sh.status !== 'delivered' && order.status !== 'cancelled';

  const update = async (body: ShipmentUpdate) => {
    setBusy(true);
    setErr(null);
    try {
      await ordersAdminApi.updateShipment(order.id, body);
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const syncTracking = async () => {
    setBusy(true);
    setErr(null);
    try {
      await ordersAdminApi.syncShipment(order.id);
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Sync failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold uppercase text-muted-foreground">Delivery</span>
        <span className="font-mono text-muted-foreground">{sh.trackingId}</span>
        <Badge variant={SHIPMENT_BADGE[sh.status]}>{shipLabel(sh.status)}</Badge>
        <span className="text-muted-foreground">via {sh.carrier}</span>
        {sh.expectedAt && sh.status !== 'delivered' && (
          <span className="text-muted-foreground">arriving {fmtShipDate(sh.expectedAt)}</span>
        )}
        {sh.deliveredAt && (
          <span className="text-muted-foreground">delivered {fmtShipDate(sh.deliveredAt)}</span>
        )}
        {sh.attempts > 0 && (
          <span className="text-destructive">{sh.attempts} failed attempt{sh.attempts > 1 ? 's' : ''}</span>
        )}
        {sh.carrier === 'bluedart' && (
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void syncTracking()}>
            Sync from Blue Dart
          </Button>
        )}
      </div>
      {(sh.agentName || sh.lastLocation) && (
        <p className="mt-1 text-xs text-muted-foreground">
          {sh.agentName && (
            <>
              Agent: <span className="font-medium text-foreground">{sh.agentName}</span>
              {sh.agentPhone ? ` (${sh.agentPhone})` : ''}
            </>
          )}
          {sh.agentName && sh.lastLocation && ' · '}
          {sh.lastLocation && `last seen near ${sh.lastLocation}`}
        </p>
      )}

      {active && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              className={cn(inputCls, 'w-36')}
              placeholder="Agent name"
              value={agentName}
              onChange={(e) => setAgentName(e.target.value)}
            />
            <input
              className={cn(inputCls, 'w-36')}
              placeholder="Agent mobile"
              inputMode="tel"
              value={agentPhone}
              onChange={(e) => setAgentPhone(e.target.value.replace(/[^\d+]/g, ''))}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || !agentName.trim()}
              onClick={() =>
                void update({
                  agentName: agentName.trim(),
                  ...(agentPhone.trim() ? { agentPhone: agentPhone.trim() } : {}),
                })
              }
            >
              Assign agent
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              className={cn(inputCls, 'w-44')}
              placeholder="Current location (hub/area)"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void update({ status: 'picked_up', ...(location.trim() ? { location: location.trim() } : {}) })}>
              Picked up
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void update({ status: 'in_transit', ...(location.trim() ? { location: location.trim() } : {}) })}>
              In transit
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void update({ status: 'out_for_delivery', ...(location.trim() ? { location: location.trim() } : {}) })}>
              Out for delivery
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              className={cn(inputCls, 'w-28')}
              placeholder="Customer OTP"
              inputMode="numeric"
              maxLength={4}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            />
            <Button type="button" size="sm" disabled={busy || otp.length !== 4} onClick={() => void update({ status: 'delivered', otp })}>
              Delivered · verify OTP
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={busy}
              onClick={() => void update({ status: 'failed', note: 'Attempt unsuccessful' })}
            >
              Attempt failed
            </Button>
            <span className="text-xs text-muted-foreground">
              The customer reads the OTP from their order page at handover.
            </span>
          </div>
        </div>
      )}

      {sh.events.length > 0 && (
        <ul className="mt-2 space-y-0.5 border-t border-border pt-2 text-[11px] text-muted-foreground">
          {[...sh.events].reverse().map((e, i) => (
            <li key={i}>
              {fmtShipDate(e.at)} — {shipLabel(e.status)}
              {e.location ? ` · ${e.location}` : ''}
              {e.note ? ` · ${e.note}` : ''}
            </li>
          ))}
        </ul>
      )}
      {err && <p className="mt-1 text-xs text-destructive">{err}</p>}
    </div>
  );
}

const REFUND_REASONS = [
  'Customer cancelled the order',
  'Item returned after delivery',
  'Damaged or defective item',
  'Wrong item shipped',
  'Delivery failed',
  'Goodwill / price adjustment',
] as const;

function OrderRow({ order, onChanged }: { order: OrderDto; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [refundMode, setRefundMode] = useState<'full' | 'partial'>('full');
  const [refundAmt, setRefundAmt] = useState('');
  const [reasonPick, setReasonPick] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // What is left to give back: the order total minus refunds already issued.
  const refunded = order.refund?.amount ?? 0;
  const refundable = Math.max(0, order.totals.total - refunded);
  const canRefund = refundable > 0 && (order.paymentStatus === 'paid' || refunded > 0);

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
    const amount = refundMode === 'partial' ? Number(refundAmt) * 100 : refundable;
    const reason = reasonPick === 'other' ? refundReason.trim() : reasonPick;
    if (!confirm(`Refund ${formatInr(amount)} on ${order.orderNo}?`)) return;
    setBusy(true);
    setErr(null);
    try {
      await ordersAdminApi.refund(order.id, {
        ...(refundMode === 'partial' ? { amount } : {}),
        ...(reason ? { reason } : {}),
      });
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Refund failed');
    } finally {
      setBusy(false);
    }
  };

  const partialInvalid =
    refundMode === 'partial' &&
    (!refundAmt || Number(refundAmt) <= 0 || Number(refundAmt) * 100 > refundable);

  return (
    <li className="rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center gap-2 p-3">
        <button type="button" onClick={() => setOpen((o) => !o)} className="text-muted-foreground" aria-label="Toggle">
          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{orderItemsLabel(order.items)}</p>
          <p className="truncate text-xs text-muted-foreground">
            <span className="font-mono">{order.orderNo}</span> ·{' '}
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

          <ShipmentAdminPanel order={order} onChanged={onChanged} />
          <ReturnAdminPanel order={order} onChanged={onChanged} />
          <RefundRecords order={order} onChanged={onChanged} />

          {(canRefund || refunded > 0) && (
            <div className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-xs font-semibold uppercase text-muted-foreground">Refund</span>
                <span className="text-xs text-muted-foreground">
                  Order total <span className="font-medium text-foreground">{formatInr(order.totals.total)}</span>
                  {' · '}already refunded <span className="font-medium text-foreground">{formatInr(refunded)}</span>
                  {' · '}refundable <span className="font-semibold text-foreground">{formatInr(refundable)}</span>
                </span>
              </div>

              {!canRefund ? (
                <p className="text-xs text-muted-foreground">
                  This order is fully refunded — nothing left to give back.
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-3">
                    {(
                      [
                        { v: 'full', label: `Full refund (${formatInr(refundable)})` },
                        { v: 'partial', label: 'Part of the amount' },
                      ] as const
                    ).map((o) => (
                      <label key={o.v} className="flex cursor-pointer items-center gap-1.5 text-sm">
                        <input
                          type="radio"
                          name={`refund-mode-${order.id}`}
                          className="cursor-pointer accent-[hsl(var(--primary))]"
                          checked={refundMode === o.v}
                          onChange={() => setRefundMode(o.v)}
                        />
                        {o.label}
                      </label>
                    ))}
                    {refundMode === 'partial' && (
                      <input
                        className={cn(inputCls, 'w-28')}
                        inputMode="numeric"
                        placeholder={`₹ up to ${Math.floor(refundable / 100)}`}
                        value={refundAmt}
                        onChange={(e) => setRefundAmt(e.target.value.replace(/\D/g, ''))}
                        aria-label="Refund amount in rupees"
                      />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      className={cn(inputCls, 'cursor-pointer')}
                      value={reasonPick}
                      onChange={(e) => setReasonPick(e.target.value)}
                      aria-label="Refund reason"
                    >
                      <option value="">Why is this refunded?</option>
                      {REFUND_REASONS.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                      <option value="other">Other…</option>
                    </select>
                    {reasonPick === 'other' && (
                      <input
                        className={cn(inputCls, 'w-52')}
                        placeholder="Write the reason"
                        value={refundReason}
                        onChange={(e) => setRefundReason(e.target.value)}
                      />
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={refund}
                      disabled={
                        busy ||
                        partialInvalid ||
                        !reasonPick ||
                        (reasonPick === 'other' && !refundReason.trim())
                      }
                    >
                      Issue refund
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      {order.paymentMethod === 'razorpay'
                        ? 'Money goes back to the customer’s original payment method.'
                        : 'COD — paid out to the customer’s UPI/bank details.'}
                    </span>
                  </div>
                </>
              )}
            </div>
          )}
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
  const [debouncedQ, setDebouncedQ] = useState('');
  const [loading, setLoading] = useState(false);

  // Debounce the order-no search box so typing doesn't fire a request per
  // keystroke — status/payment filters are discrete selects, no debounce needed.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);

  const load = useCallback(() => {
    setLoading(true);
    ordersAdminApi
      .list({ page, ...(status ? { status } : {}), ...(paymentStatus ? { paymentStatus } : {}), ...(debouncedQ ? { q: debouncedQ } : {}) })
      .then((r) => {
        setOrders(r.data);
        setMeta(r.meta);
      })
      .finally(() => setLoading(false));
  }, [page, status, paymentStatus, debouncedQ]);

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
