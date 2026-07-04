'use client';

import { useState } from 'react';
import { ordersAdminApi } from '@/lib/client-api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BadgeProps } from '@/components/ui/badge';
import type {
  OrderDto,
  RefundRecordDto,
  ReturnPickupDto,
  ReturnPickupUpdate,
} from '@mobile-planet/types';

const inputCls =
  'h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';

const STATUS_BADGE: Record<RefundRecordDto['status'], BadgeProps['variant']> = {
  initiated: 'accent',
  processing: 'primary',
  completed: 'success',
  failed: 'destructive',
};

const GATEWAY_LABEL: Record<RefundRecordDto['gateway'], string> = {
  razorpay: 'Razorpay → original payment method',
  razorpayx: 'Razorpay payout → customer UPI/bank',
  manual: 'manual bank/UPI payout (COD)',
  store_credit: 'store-credit coupon',
};

/** The customer's UPI/bank payout details (full account number — ops needs it
 *  for the manual fallback when RazorpayX isn't doing the transfer). */
function PayoutDestination({ order }: { order: OrderDto }) {
  const d = order.refundDestination;
  if (!d) return null;
  return (
    <p className="mt-1 text-xs text-muted-foreground">
      Payout to:{' '}
      {d.mode === 'upi' ? (
        <span className="font-mono font-medium text-foreground">{d.upiId}</span>
      ) : (
        <>
          <span className="font-medium text-foreground">{d.accountHolder}</span> ·{' '}
          <span className="font-mono">A/c {d.accountNumber}</span> ·{' '}
          <span className="font-mono">IFSC {d.ifsc}</span>
        </>
      )}
    </p>
  );
}

const fmtDate = (iso?: string): string | null =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : null;

/** The order's tracked refunds with the ops actions: "Check status" polls
 *  Razorpay for in-flight refunds; "Mark payout done" settles manual (COD)
 *  payouts. */
export function RefundRecords({ order, onChanged }: { order: OrderDto; onChanged: () => void }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!order.refunds || order.refunds.length === 0) return null;

  const run = async (refundId: string, action: 'sync' | 'complete') => {
    setBusyId(refundId);
    setErr(null);
    try {
      if (action === 'sync') await ordersAdminApi.syncRefund(order.id, refundId);
      else await ordersAdminApi.completeRefund(order.id, refundId);
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-lg border border-border p-3 text-sm">
      <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Refunds</p>
      <ul className="space-y-2">
        {order.refunds.map((r) => (
          <li key={r.refundId} className="flex flex-wrap items-center gap-2">
            <Badge variant={STATUS_BADGE[r.status]}>{r.status}</Badge>
            <span className="font-semibold">{formatInr(r.amount)}</span>
            <span className="text-xs text-muted-foreground">
              {GATEWAY_LABEL[r.gateway]} · initiated {fmtDate(r.initiatedAt)}
              {r.status !== 'completed' && r.status !== 'failed' && r.expectedBy
                ? ` · expected by ${fmtDate(r.expectedBy)}`
                : ''}
              {r.completedAt ? ` · completed ${fmtDate(r.completedAt)}` : ''}
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">{r.refundId}</span>
            {(r.gateway === 'razorpay' || r.gateway === 'razorpayx') &&
              r.status === 'processing' && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busyId === r.refundId}
                  onClick={() => void run(r.refundId, 'sync')}
                >
                  Check status
                </Button>
              )}
            {r.gateway === 'manual' && (r.status === 'initiated' || r.status === 'processing') && (
              <Button
                type="button"
                size="sm"
                disabled={busyId === r.refundId}
                onClick={() => void run(r.refundId, 'complete')}
              >
                Mark payout done
              </Button>
            )}
            {r.failReason && <span className="text-xs text-destructive">{r.failReason}</span>}
          </li>
        ))}
      </ul>
      {order.refunds.some((r) => r.gateway === 'manual' || r.gateway === 'razorpayx') &&
        (order.refundDestination ? (
          <PayoutDestination order={order} />
        ) : (
          <p className="mt-1 text-xs text-muted-foreground">
            Awaiting the customer&apos;s UPI/bank details (asked for on their order page).
          </p>
        ))}
      {err && <p className="mt-2 text-xs text-destructive">{err}</p>}
    </div>
  );
}

const PICKUP_BADGE: Record<ReturnPickupDto['status'], BadgeProps['variant']> = {
  scheduled: 'accent',
  agent_assigned: 'primary',
  out_for_pickup: 'primary',
  picked_up: 'success',
  failed: 'destructive',
};

const pickupLabel = (s: ReturnPickupDto['status']): string => s.replace(/_/g, ' ');

/** Ops controls for a booked return pickup: assign the field agent, mark it
 *  out-for-pickup with a live location, and record picked-up/failed attempts.
 *  (When DHL goes live these same milestones arrive from carrier webhooks.) */
function PickupAdminPanel({ order, onChanged }: { order: OrderDto; onChanged: () => void }) {
  const p = order.returnRequest?.pickup;
  const [agentName, setAgentName] = useState(p?.agentName ?? '');
  const [agentPhone, setAgentPhone] = useState(p?.agentPhone ?? '');
  const [location, setLocation] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!p) return null;

  const active = order.returnRequest?.status === 'approved' && p.status !== 'picked_up';

  const update = async (body: ReturnPickupUpdate) => {
    setBusy(true);
    setErr(null);
    try {
      await ordersAdminApi.updateReturnPickup(order.id, body);
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2 rounded-md border border-border bg-background p-2.5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold uppercase text-muted-foreground">Pickup</span>
        <span className="font-mono text-muted-foreground">{p.trackingId}</span>
        <Badge variant={PICKUP_BADGE[p.status]}>{pickupLabel(p.status)}</Badge>
        <span className="text-muted-foreground">via {p.carrier}</span>
        {p.expectedAt && (
          <span className="text-muted-foreground">
            expected {fmtDate(p.expectedAt)}
          </span>
        )}
      </div>
      {(p.agentName || p.lastLocation) && (
        <p className="mt-1 text-xs text-muted-foreground">
          {p.agentName && (
            <>
              Agent: <span className="font-medium text-foreground">{p.agentName}</span>
              {p.agentPhone ? ` (${p.agentPhone})` : ''}
            </>
          )}
          {p.agentName && p.lastLocation && ' · '}
          {p.lastLocation && `last seen near ${p.lastLocation}`}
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
                  status: 'agent_assigned',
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
              placeholder="Current location (area)"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || !location.trim()}
              onClick={() => void update({ status: 'out_for_pickup', location: location.trim() })}
            >
              Out for pickup
            </Button>
            <Button type="button" size="sm" disabled={busy} onClick={() => void update({ status: 'picked_up' })}>
              Picked up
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
          </div>
        </div>
      )}

      {p.events.length > 0 && (
        <ul className="mt-2 space-y-0.5 border-t border-border pt-2 text-[11px] text-muted-foreground">
          {p.events.map((e, i) => (
            <li key={i}>
              {fmtDate(e.at)} — {pickupLabel(e.status)}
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

/** The order's return case for ops: approve/reject a request, then confirm the
 *  item came back (store drop-off or courier) — which releases the
 *  refund/store credit. */
export function ReturnAdminPanel({ order, onChanged }: { order: OrderDto; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const rr = order.returnRequest;
  if (!rr) return null;

  const decide = async (action: 'approve' | 'reject') => {
    const what =
      action === 'approve'
        ? 'approve this return? The refund/credit is issued once the item is received'
        : 'reject this return request?';
    if (!confirm(`${order.orderNo}: ${what}`)) return;
    setBusy(true);
    setErr(null);
    try {
      await ordersAdminApi.decideReturn(order.id, { action });
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const received = async () => {
    const via = rr.method === 'dropoff' ? 'dropped off at the store' : 'received from the courier';
    const outcome = rr.type === 'exchange' ? 'issue the store-credit coupon' : 'initiate the refund';
    if (!confirm(`${order.orderNo}: item ${via} and inspection passed? This will ${outcome}.`)) return;
    setBusy(true);
    setErr(null);
    try {
      await ordersAdminApi.markReturnReceived(order.id);
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const statusVariant: BadgeProps['variant'] =
    rr.status === 'requested'
      ? 'destructive'
      : rr.status === 'received'
        ? 'success'
        : rr.status === 'rejected'
          ? 'outline'
          : 'accent';

  return (
    <div className="rounded-lg border border-border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs font-semibold uppercase text-muted-foreground">
          Return · {rr.type === 'exchange' ? 'Return & Buy (store credit)' : 'Refund'}
        </p>
        <Badge variant={statusVariant}>{rr.status}</Badge>
        <Badge variant="outline">{rr.method === 'dropoff' ? 'store drop-off' : 'courier pickup'}</Badge>
      </div>
      {rr.method === 'dropoff' && rr.storeName && (
        <p className="mt-1 font-medium">
          {rr.storeName}
          {rr.dropSlot ? ` · ${rr.dropSlot}` : ''}
        </p>
      )}
      <p className="mt-1">
        {rr.reason}
        <span className="text-xs text-muted-foreground">
          {' '}
          · requested {new Date(rr.requestedAt).toLocaleDateString('en-IN')}
        </span>
      </p>
      {rr.type === 'refund' &&
        order.paymentMethod === 'cod' &&
        (rr.status === 'requested' || rr.status === 'approved') &&
        (order.refundDestination ? (
          <PayoutDestination order={order} />
        ) : (
          <p className="mt-1 text-xs text-muted-foreground">
            COD refund — the customer hasn&apos;t added UPI/bank payout details yet.
          </p>
        ))}

      {rr.status === 'requested' && (
        <div className="mt-2 flex gap-2">
          <Button type="button" size="sm" onClick={() => void decide('approve')} disabled={busy}>
            Approve return
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => void decide('reject')} disabled={busy}>
            Reject
          </Button>
        </div>
      )}
      {rr.method === 'pickup' && rr.pickup && <PickupAdminPanel order={order} onChanged={onChanged} />}
      {rr.status === 'approved' && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={() => void received()} disabled={busy}>
            {rr.method === 'dropoff' ? 'Item dropped off · received' : 'Item received · inspection passed'}
          </Button>
          <span className="text-xs text-muted-foreground">
            {rr.type === 'exchange' ? 'Issues the store-credit coupon' : 'Initiates the money-back refund'}{' '}
            after inspection.
          </span>
        </div>
      )}
      {rr.status === 'received' && rr.receivedAt && (
        <p className="mt-1 text-xs text-muted-foreground">
          Received {new Date(rr.receivedAt).toLocaleDateString('en-IN')}
        </p>
      )}
      {rr.creditCouponCode && (
        <p className="mt-1 text-xs">
          Store credit coupon <span className="font-mono font-semibold">{rr.creditCouponCode}</span>
        </p>
      )}
      {err && <p className="mt-2 text-xs text-destructive">{err}</p>}
    </div>
  );
}
