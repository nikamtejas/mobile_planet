'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock, Download, Landmark, RotateCcw, Truck } from 'lucide-react';
import { apiBase, dropoffApi, getToken, orderApi, settingsApi, type StoreSearchOrigin } from '@/lib/client-api';
import { trackOnce } from '@/lib/analytics';
import { OrderSummary } from '@/components/checkout/order-summary';
import { locate, StoreMeta } from '@/components/stores/nearby';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  DropoffOptionsDto,
  OrderDto,
  RefundRecordDto,
  ReturnMethod,
  ReturnPickupDto,
} from '@mobile-planet/types';

const inputCls =
  'w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';

const PICKUP_STEPS = ['scheduled', 'agent_assigned', 'out_for_pickup', 'picked_up'] as const;
const PICKUP_STEP_LABELS = ['Scheduled', 'Agent assigned', 'Out for pickup', 'Picked up'] as const;

const DELIVERY_STEPS = ['Order confirmed', 'Packed', 'Shipped', 'Out for delivery', 'Delivered'] as const;
const PICKUP_ORDER_STEPS = ['Order confirmed', 'Packed', 'Ready for pickup', 'Picked up'] as const;

const EVENT_LABELS: Record<string, string> = {
  booked: 'Shipment booked',
  picked_up: 'Picked up by courier',
  in_transit: 'In transit',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  failed: 'Delivery attempt failed',
};

const fmtArrive = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

/** The one Amazon-style tracker: Order confirmed → Packed → Shipped → Out for
 *  delivery → Delivered, shown only once the purchase is confirmed. The order
 *  status and the courier shipment are merged into a single strip; agent info,
 *  handover OTP and the full event trail (collapsed) live here too. */
function OrderTracker({ order }: { order: OrderDto }) {
  const bought = order.paymentStatus === 'paid' || order.paymentMethod === 'cod';
  if (!bought || order.status === 'created' || order.status === 'cancelled') return null;

  const isPickup = order.fulfilment?.mode === 'pickup';
  const sh = order.shipment;
  const steps = isPickup ? PICKUP_ORDER_STEPS : DELIVERY_STEPS;
  const last = steps.length - 1;

  let idx =
    ({ confirmed: 0, packed: 1, shipped: 2, delivered: last } as Record<string, number>)[
      order.status
    ] ?? 0;
  if (!isPickup && sh) {
    if (sh.status === 'out_for_delivery' || sh.status === 'failed') idx = Math.max(idx, 3);
    else if (sh.status === 'delivered') idx = last;
  }

  const failed = sh?.status === 'failed';
  const codDue = order.paymentMethod === 'cod' && order.paymentStatus === 'pending';
  const eta = sh?.expectedAt ?? order.promisedAt;
  const delivered = order.status === 'delivered' || sh?.status === 'delivered';

  return (
    <section className="mt-8 rounded-xl border border-border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <Truck className="h-4 w-4" aria-hidden />
          {isPickup ? 'Pickup status' : 'Delivery status'}
        </h2>
        {delivered ? (
          <span className="text-xs font-semibold text-primary">
            {isPickup
              ? 'Picked up'
              : `Delivered${sh?.deliveredAt ? ` ${fmtArrive(sh.deliveredAt)}` : ''}`}
          </span>
        ) : !isPickup && eta ? (
          <span className="text-xs font-semibold text-primary">Arriving by {fmtArrive(eta)}</span>
        ) : null}
      </div>

      <ol
        className={cn(
          'mt-4 grid gap-1 text-center text-[11px]',
          isPickup ? 'grid-cols-4' : 'grid-cols-5',
        )}
      >
        {steps.map((label, i) => {
          const done = i <= idx;
          return (
            <li key={label} className="flex flex-col items-center gap-0.5">
              <span
                className={cn(
                  'flex h-6 w-6 items-center justify-center rounded-full border text-[10px]',
                  done
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border text-muted-foreground',
                )}
              >
                {i + 1}
              </span>
              <span className={done ? 'font-medium text-foreground' : 'text-muted-foreground'}>
                {label}
              </span>
            </li>
          );
        })}
      </ol>

      {failed && sh && (
        <p className="mt-3 text-xs text-muted-foreground">
          The last delivery attempt did not go through (attempt {sh.attempts}). We are re-attempting
          on the next working day — no action needed from you.
        </p>
      )}

      {sh && (sh.agentName || sh.lastLocation) && !delivered && (
        <p className="mt-3 text-xs text-muted-foreground">
          {sh.agentName && (
            <>
              Delivery agent: <span className="font-medium text-foreground">{sh.agentName}</span>
              {sh.agentPhone ? ` (${sh.agentPhone})` : ''}
            </>
          )}
          {sh.agentName && sh.lastLocation && ' · '}
          {sh.lastLocation && `last seen near ${sh.lastLocation}`}
        </p>
      )}

      {sh?.otp && (sh.status === 'out_for_delivery' || failed) && (
        <div className="mt-3 rounded-md bg-primary/10 px-3 py-2 text-center">
          <p className="text-xs text-muted-foreground">Share this OTP with the delivery agent</p>
          <p className="font-mono text-xl font-bold tracking-[0.4em] text-primary">{sh.otp}</p>
          {codDue && (
            <p className="mt-1 text-xs text-muted-foreground">
              Cash on Delivery — please keep {formatInr(order.totals.total)} ready.
            </p>
          )}
        </div>
      )}

      {sh && sh.events.length > 0 && (
        <details className="mt-3 border-t border-border pt-2">
          <summary className="cursor-pointer text-xs font-medium text-accent">
            See all updates
          </summary>
          <p className="mt-2 font-mono text-[11px] text-muted-foreground">
            Tracking ID: {sh.trackingId}
          </p>
          <ul className="mt-1 space-y-0.5 text-[11px] text-muted-foreground">
            {[...sh.events].reverse().map((e, i) => (
              <li key={i}>
                {fmtShort(e.at)} — {EVENT_LABELS[e.status] ?? e.status.replace(/_/g, ' ')}
                {e.location ? ` · ${e.location}` : ''}
                {e.note ? ` · ${e.note}` : ''}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

/** Live pickup tracker (Amazon-style): where the pickup stands, who is coming,
 *  roughly where they are, and by when to expect them. */
function PickupTracker({ pickup }: { pickup: ReturnPickupDto }) {
  const failed = pickup.status === 'failed';
  const idx = PICKUP_STEPS.indexOf(pickup.status as (typeof PICKUP_STEPS)[number]);
  return (
    <div className="mt-2 rounded-md border border-border p-3">
      <p className="text-xs font-semibold uppercase text-muted-foreground">
        Pickup · <span className="font-mono normal-case">{pickup.trackingId}</span>
      </p>

      {failed ? (
        <p className="mt-2 text-xs text-muted-foreground">
          The last pickup attempt didn’t go through — we’re rescheduling it. No action needed from
          you.
        </p>
      ) : (
        <ol className="mt-2 grid grid-cols-4 gap-1 text-center text-[11px]">
          {PICKUP_STEP_LABELS.map((label, i) => {
            const done = idx >= 0 && i <= idx;
            return (
              <li key={label} className="flex flex-col items-center gap-0.5">
                <span
                  className={cn(
                    'flex h-5 w-5 items-center justify-center rounded-full border text-[9px]',
                    done
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border text-muted-foreground',
                  )}
                >
                  {i + 1}
                </span>
                <span className={done ? 'text-foreground' : 'text-muted-foreground'}>{label}</span>
              </li>
            );
          })}
        </ol>
      )}

      {pickup.agentName && (
        <p className="mt-2 text-xs">
          Agent: <span className="font-medium">{pickup.agentName}</span>
          {pickup.agentPhone ? ` · ${pickup.agentPhone}` : ''}
        </p>
      )}
      {pickup.status === 'out_for_pickup' && pickup.lastLocation && (
        <p className="mt-1 rounded-md bg-primary/10 px-2 py-1.5 text-xs font-medium text-primary">
          Your pickup agent is near {pickup.lastLocation} — please keep the device ready.
        </p>
      )}
      {pickup.status === 'picked_up' ? (
        <p className="mt-1 text-xs text-muted-foreground">
          Collected — a quick inspection is next, then your refund/credit is issued.
        </p>
      ) : (
        !failed &&
        pickup.expectedAt && (
          <p className="mt-1 text-xs text-muted-foreground">
            Agent expected by{' '}
            {new Date(pickup.expectedAt).toLocaleDateString('en-IN', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
            })}
          </p>
        )
      )}
    </div>
  );
}

/** Request-a-return box (7-day window), or the status of an existing request. */
function ReturnPanel({ order, onUpdated }: { order: OrderDto; onUpdated: (o: OrderDto) => void }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<'refund' | 'exchange'>('refund');
  const [method, setMethod] = useState<ReturnMethod>('pickup');
  const [dropOptions, setDropOptions] = useState<DropoffOptionsDto | null>(null);
  const [dropPincode, setDropPincode] = useState(order.address.pincode);
  const [storeId, setStoreId] = useState('');
  const [slot, setSlot] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // Admin-configurable return window; 7 is only the pre-fetch placeholder.
  const [windowDays, setWindowDays] = useState(7);

  useEffect(() => {
    void settingsApi.get().then((r) => setWindowDays(r.data.returnWindowDays)).catch(() => {});
  }, []);

  const searchDropStores = useCallback(async (origin: StoreSearchOrigin) => {
    try {
      const r = await dropoffApi(origin);
      setDropOptions(r.data);
      // With a resolved origin the list is distance-ranked — preselect the closest.
      setStoreId(r.data.origin ? (r.data.stores[0]?.store.id ?? '') : '');
      setSlot('');
    } catch {
      setErr('Could not load stores — try courier pickup instead');
    }
  }, []);

  // Nearby stores load as soon as drop-off is picked, seeded with the
  // order's delivery pincode; the customer can re-search or use live location.
  useEffect(() => {
    if (method !== 'dropoff' || dropOptions) return;
    void searchDropStores({ pincode: order.address.pincode });
  }, [method, dropOptions, order.address.pincode, searchDropStores]);

  const rr = order.returnRequest;
  const deliveredAt = [...order.timeline].reverse().find((t) => t.status === 'delivered')?.at;
  const withinWindow =
    !!deliveredAt &&
    Date.now() - new Date(deliveredAt).getTime() <= windowDays * 24 * 60 * 60 * 1000;
  const eligible =
    order.status === 'delivered' && order.paymentStatus === 'paid' && !rr && withinWindow;

  if (rr) {
    const dropoffDetails = rr.method === 'dropoff' && rr.storeName && (
      <div className="mt-2 rounded-md bg-primary/10 px-3 py-2">
        <p className="font-semibold text-primary">Drop off at {rr.storeName}</p>
        {rr.dropSlot && <p className="text-xs text-primary/80">{rr.dropSlot}</p>}
      </div>
    );
    return (
      <section className="rounded-xl border border-border bg-card p-4 text-sm">
        <h2 className="mb-2 flex items-center gap-2 font-semibold">
          <RotateCcw className="h-4 w-4" aria-hidden />
          Return · {rr.type === 'exchange' ? 'Return & Buy' : 'Refund'}
        </h2>
        {rr.status === 'requested' && (
          <div>
            <p className="text-muted-foreground">
              Requested on {new Date(rr.requestedAt).toLocaleDateString('en-IN')} — our team is
              reviewing it. Updates arrive in your{' '}
              <Link href="/account/support" className="text-accent underline">
                support chat
              </Link>
              .
            </p>
            {dropoffDetails && (
              <>
                {dropoffDetails}
                <p className="mt-1 text-xs text-muted-foreground">
                  Please wait for approval before heading to the store.
                </p>
              </>
            )}
          </div>
        )}
        {rr.status === 'approved' && (
          <div>
            <p className="text-muted-foreground">
              Approved — {rr.method === 'dropoff'
                ? 'drop the device off at the store below. Carry the order number and a valid ID.'
                : 'keep the device, box and accessories ready; our pickup agent will collect it from your address.'}{' '}
              Your {rr.type === 'exchange' ? 'store credit' : 'refund'} is issued after a quick
              inspection when we receive it.
            </p>
            {dropoffDetails}
            {rr.method === 'pickup' && rr.pickup && <PickupTracker pickup={rr.pickup} />}
          </div>
        )}
        {rr.status === 'received' && (
          <p className="text-muted-foreground">
            We received your device
            {rr.receivedAt ? ` on ${new Date(rr.receivedAt).toLocaleDateString('en-IN')}` : ''} and
            it passed inspection.{' '}
            {rr.type === 'refund' ? 'Track your refund below.' : ''}
          </p>
        )}
        {rr.creditCouponCode && (
          <div>
            <p className="mt-2 text-muted-foreground">Your store credit code:</p>
            <p className="mt-2 rounded-md bg-primary/10 px-3 py-2 text-center font-mono text-base font-bold tracking-wider text-primary">
              {rr.creditCouponCode}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Apply it as a coupon at checkout — valid for 90 days.
            </p>
            <Link
              href="/search"
              className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'mt-3 w-full')}
            >
              Pick your next phone
            </Link>
          </div>
        )}
        {rr.status === 'rejected' && (
          <p className="text-muted-foreground">
            This request was declined — see your{' '}
            <Link href="/account/support" className="text-accent underline">
              support chat
            </Link>{' '}
            for details.
          </p>
        )}
      </section>
    );
  }

  if (!eligible) {
    // Explain the policy instead of hiding it — customers looked for this in
    // support without knowing returns open only after delivery.
    const active = ['created', 'confirmed', 'packed', 'shipped'].includes(order.status);
    const windowClosed = order.status === 'delivered' && !withinWindow;
    if (!active && !windowClosed) return null;
    return (
      <section className="rounded-xl border border-border bg-card p-4 text-sm">
        <h2 className="mb-2 flex items-center gap-2 font-semibold">
          <RotateCcw className="h-4 w-4" aria-hidden />
          Returns & refunds
        </h2>
        <p className="text-muted-foreground">
          {windowClosed
            ? `This order was delivered more than ${windowDays} days ago — the return window has closed.`
            : `You can request a refund or a Return & Buy exchange here within ${windowDays} days after delivery.`}{' '}
          Need help now?{' '}
          <Link href="/account/support" className="text-accent underline">
            Chat with support
          </Link>
          .
        </p>
      </section>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const { data } = await orderApi.requestReturn(order.id, {
        type,
        reason,
        method,
        ...(method === 'dropoff' ? { storeId, slot } : {}),
      });
      onUpdated(data);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Could not submit the request');
    } finally {
      setBusy(false);
    }
  };

  const dropoffIncomplete = method === 'dropoff' && (!storeId || !slot);

  return (
    <section className="rounded-xl border border-border bg-card p-4 text-sm">
      <h2 className="mb-2 flex items-center gap-2 font-semibold">
        <RotateCcw className="h-4 w-4" aria-hidden />
        Problem with this order?
      </h2>
      {!open ? (
        <>
          <p className="mb-3 text-muted-foreground">
            Returns are accepted within {windowDays} days of delivery.
          </p>
          <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
            Request a return
          </Button>
        </>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          {(
            [
              { v: 'refund', title: 'Refund', desc: 'Get your money back' },
              { v: 'exchange', title: 'Return & Buy', desc: 'Instant store credit for your next phone' },
            ] as const
          ).map((opt) => (
            <label
              key={opt.v}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-lg border p-3',
                type === opt.v ? 'border-primary bg-primary/5' : 'border-border',
              )}
            >
              <input
                type="radio"
                name="returnType"
                className="mt-1 cursor-pointer accent-[hsl(var(--primary))]"
                checked={type === opt.v}
                onChange={() => setType(opt.v)}
              />
              <span>
                <span className="font-semibold">{opt.title}</span>
                <br />
                <span className="text-muted-foreground">{opt.desc}</span>
              </span>
            </label>
          ))}
          <div>
            <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">
              How will you return it?
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { v: 'pickup', title: 'Courier pickup', desc: 'We collect from your address' },
                  { v: 'dropoff', title: 'Store drop-off', desc: 'Faster — hand it to a store' },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.v}
                  className={cn(
                    'cursor-pointer rounded-lg border p-2.5',
                    method === opt.v ? 'border-primary bg-primary/5' : 'border-border',
                  )}
                >
                  <input
                    type="radio"
                    name="returnMethod"
                    className="sr-only"
                    checked={method === opt.v}
                    onChange={() => setMethod(opt.v)}
                  />
                  <span className="block text-sm font-semibold">{opt.title}</span>
                  <span className="block text-xs text-muted-foreground">{opt.desc}</span>
                </label>
              ))}
            </div>
          </div>
          {method === 'dropoff' && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <input
                  className={cn(inputCls, 'w-32')}
                  inputMode="numeric"
                  placeholder="Pincode"
                  aria-label="Pincode"
                  value={dropPincode}
                  onChange={(e) => setDropPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={dropPincode.length !== 6}
                  onClick={() => void searchDropStores({ pincode: dropPincode })}
                >
                  Search
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setErr(null);
                    void locate()
                      .then((pos) => searchDropStores(pos))
                      .catch((e2) =>
                        setErr(e2 instanceof Error ? e2.message : 'Could not get your location'),
                      );
                  }}
                >
                  Use my location
                </Button>
              </div>
              {!dropOptions ? (
                <p className="text-xs text-muted-foreground">Loading stores…</p>
              ) : (
                <>
                  {dropOptions.origin && (
                    <p className="text-xs text-muted-foreground">
                      Closest stores first
                      {dropOptions.origin.source === 'approximate' ? ' (approximate distances)' : ''}.
                    </p>
                  )}
                  <div className="max-h-72 space-y-2 overflow-y-auto">
                    {dropOptions.stores.map((opt) => (
                      <label
                        key={opt.store.id}
                        className={cn(
                          'flex cursor-pointer items-start gap-3 rounded-lg border p-2.5',
                          storeId === opt.store.id ? 'border-primary bg-primary/5' : 'border-border',
                        )}
                      >
                        <input
                          type="radio"
                          name="dropStore"
                          className="mt-1 cursor-pointer accent-[hsl(var(--primary))]"
                          checked={storeId === opt.store.id}
                          onChange={() => {
                            setStoreId(opt.store.id);
                            setSlot('');
                          }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="text-sm font-semibold">{opt.store.name}</span>
                          {opt.nearby && (
                            <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-primary">
                              Nearby
                            </span>
                          )}
                          <br />
                          <span className="text-xs text-muted-foreground">
                            {opt.store.address}, {opt.store.city} - {opt.store.pincode}
                          </span>
                          <StoreMeta info={opt} />
                        </span>
                      </label>
                    ))}
                  </div>
                  {storeId && (
                    <select
                      className={cn(inputCls, 'cursor-pointer')}
                      value={slot}
                      onChange={(e) => setSlot(e.target.value)}
                      required
                    >
                      <option value="">Choose a drop-off slot…</option>
                      {(
                        dropOptions.stores.find((s) => s.store.id === storeId)?.slots ??
                        dropOptions.slots
                      ).map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              )}
            </div>
          )}
          <textarea
            className={cn(inputCls, 'min-h-20')}
            placeholder="What went wrong?"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
          <div className="flex gap-2">
            <Button
              type="submit"
              size="sm"
              disabled={busy || reason.trim().length < 5 || dropoffIncomplete}
            >
              {busy ? 'Submitting…' : 'Submit request'}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
          {err && <p className="text-destructive">{err}</p>}
        </form>
      )}
    </section>
  );
}

const GATEWAY_NOTE: Record<RefundRecordDto['gateway'], string> = {
  razorpay: 'to your original payment method',
  razorpayx: 'to your UPI/bank account via Razorpay',
  manual: 'bank/UPI payout — add your details above',
  store_credit: 'issued as store credit',
};

/** COD refunds are transferred via Razorpay to a UPI ID or bank account the
 *  customer provides here — shown once a refund is on its way (return
 *  requested/approved, or a payout pending) until the money has left. */
function RefundPayoutPanel({
  order,
  onUpdated,
}: {
  order: OrderDto;
  onUpdated: (o: OrderDto) => void;
}) {
  const [mode, setMode] = useState<'upi' | 'bank'>('upi');
  const [upiId, setUpiId] = useState('');
  const [holder, setHolder] = useState(order.address.name);
  const [accountNo, setAccountNo] = useState('');
  const [accountNo2, setAccountNo2] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (order.paymentMethod !== 'cod') return null;
  const rr = order.returnRequest;
  const refundReturnActive =
    rr?.type === 'refund' && ['requested', 'approved', 'received'].includes(rr.status);
  const manualPending =
    order.refunds?.some(
      (r) => r.gateway === 'manual' && (r.status === 'initiated' || r.status === 'processing'),
    ) ?? false;
  const payoutInFlight =
    order.refunds?.some(
      (r) => r.gateway === 'razorpayx' && (r.status === 'processing' || r.status === 'completed'),
    ) ?? false;
  const dest = order.refundDestination;
  if (!refundReturnActive && !manualPending && !dest) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (mode === 'bank' && accountNo !== accountNo2) {
      setErr('Account numbers do not match');
      return;
    }
    setBusy(true);
    try {
      const { data } = await orderApi.submitRefundDestination(
        order.id,
        mode === 'upi'
          ? { mode: 'upi', upiId: upiId.trim() }
          : {
              mode: 'bank',
              accountHolder: holder.trim(),
              accountNumber: accountNo.trim(),
              ifsc: ifsc.trim().toUpperCase(),
            },
      );
      onUpdated(data);
      setEditing(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save details');
    } finally {
      setBusy(false);
    }
  };

  const showForm = editing || (!dest && (refundReturnActive || manualPending));

  return (
    <section className="rounded-xl border border-border bg-card p-4 text-sm">
      <h2 className="mb-2 flex items-center gap-2 font-semibold">
        <Landmark className="h-4 w-4" aria-hidden />
        Refund payout details
      </h2>

      {dest && !showForm && (
        <div>
          <p className="text-muted-foreground">Your refund will be transferred via Razorpay to:</p>
          <div className="mt-2 rounded-md bg-primary/10 px-3 py-2">
            {dest.mode === 'upi' ? (
              <p className="font-mono font-semibold text-primary">{dest.upiId}</p>
            ) : (
              <>
                <p className="font-semibold text-primary">{dest.accountHolder}</p>
                <p className="font-mono text-xs text-primary/80">
                  A/c {dest.accountNumber} · IFSC {dest.ifsc}
                </p>
              </>
            )}
          </div>
          {!payoutInFlight && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-3"
              onClick={() => setEditing(true)}
            >
              Change details
            </Button>
          )}
        </div>
      )}

      {showForm && (
        <form onSubmit={(e) => void submit(e)} className="space-y-3">
          <p className="text-muted-foreground">
            This was a Cash-on-Delivery order, so tell us where to send your refund — we transfer
            it securely via Razorpay.
          </p>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Payout method">
            {(
              [
                { v: 'upi', title: 'UPI', desc: 'Instant to your UPI ID' },
                { v: 'bank', title: 'Bank account', desc: 'IMPS to your account' },
              ] as const
            ).map((o) => (
              <button
                key={o.v}
                type="button"
                role="radio"
                aria-checked={mode === o.v}
                onClick={() => setMode(o.v)}
                className={cn(
                  'rounded-lg border p-2.5 text-left',
                  mode === o.v ? 'border-primary bg-primary/10' : 'border-border',
                )}
              >
                <span className="block font-semibold">{o.title}</span>
                <span className="block text-xs text-muted-foreground">{o.desc}</span>
              </button>
            ))}
          </div>

          {mode === 'upi' ? (
            <label className="block">
              <span className="mb-1 block text-xs font-medium">UPI ID</span>
              <input
                className={inputCls}
                placeholder="name@bank"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                required
              />
            </label>
          ) : (
            <>
              <label className="block">
                <span className="mb-1 block text-xs font-medium">Account holder name</span>
                <input
                  className={inputCls}
                  value={holder}
                  onChange={(e) => setHolder(e.target.value)}
                  required
                  minLength={3}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium">Account number</span>
                <input
                  className={inputCls}
                  inputMode="numeric"
                  placeholder="9–18 digits"
                  value={accountNo}
                  onChange={(e) => setAccountNo(e.target.value.replace(/\D/g, ''))}
                  required
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium">Re-enter account number</span>
                <input
                  className={inputCls}
                  inputMode="numeric"
                  value={accountNo2}
                  onChange={(e) => setAccountNo2(e.target.value.replace(/\D/g, ''))}
                  required
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium">IFSC code</span>
                <input
                  className={cn(inputCls, 'uppercase')}
                  placeholder="HDFC0001234"
                  value={ifsc}
                  onChange={(e) => setIfsc(e.target.value.toUpperCase())}
                  required
                  maxLength={11}
                />
              </label>
            </>
          )}

          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={busy}>
              {busy ? 'Saving…' : 'Save payout details'}
            </Button>
            {editing && (
              <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            )}
          </div>
          {err && <p className="text-destructive">{err}</p>}
        </form>
      )}
    </section>
  );
}

const REFUND_STEP_LABELS = ['Initiated', 'Processing', 'Credited'] as const;

const fmtShort = (iso?: string): string | undefined =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : undefined;

/** Per-refund tracker (Amazon-style): Initiated → Processing → Credited, with
 *  the "expected by" date while the money is in flight. */
function RefundTracker({ order }: { order: OrderDto }) {
  if (!order.refunds || order.refunds.length === 0) return null;
  return (
    <section className="rounded-xl border border-border bg-card p-4 text-sm">
      <h2 className="mb-3 font-semibold">Refund status</h2>
      <ul className="space-y-4">
        {order.refunds.map((r) => (
          <li key={r.refundId}>
            <p className="font-medium">
              {formatInr(r.amount)}{' '}
              <span className="text-xs font-normal text-muted-foreground">
                {GATEWAY_NOTE[r.gateway]}
              </span>
            </p>
            {r.reason && <p className="text-xs text-muted-foreground">{r.reason}</p>}
            {r.status === 'failed' ? (
              <p className="mt-1 text-xs text-destructive">
                This refund could not be processed — our team is looking into it. Reach us via{' '}
                <Link href="/account/support" className="underline">
                  support chat
                </Link>{' '}
                for updates.
              </p>
            ) : (
              <>
                <ol className="mt-2 grid grid-cols-3 gap-1 text-center text-[11px]">
                  {REFUND_STEP_LABELS.map((label, i) => {
                    const stepIdx = r.status === 'completed' ? 2 : r.status === 'processing' ? 1 : 0;
                    const done = i <= stepIdx;
                    const date =
                      i === 0 ? fmtShort(r.initiatedAt) : i === 2 ? fmtShort(r.completedAt) : undefined;
                    return (
                      <li key={label} className="flex flex-col items-center gap-0.5">
                        <span
                          className={cn(
                            'flex h-5 w-5 items-center justify-center rounded-full border text-[9px]',
                            done
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border text-muted-foreground',
                          )}
                        >
                          {i + 1}
                        </span>
                        <span className={done ? 'text-foreground' : 'text-muted-foreground'}>
                          {label}
                        </span>
                        {date && <span className="text-muted-foreground">{date}</span>}
                      </li>
                    );
                  })}
                </ol>
                {r.status !== 'completed' && r.expectedBy && (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Expected by{' '}
                    {new Date(r.expectedBy).toLocaleDateString('en-IN', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                    })}
                  </p>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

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

  // Conversion: count the purchase once per order (COD confirms instantly;
  // online orders count once the webhook marks them paid).
  useEffect(() => {
    if (!order) return;
    const done = order.paymentMethod === 'cod' ? order.status !== 'created' : order.paymentStatus === 'paid';
    if (done) trackOnce(order.id, 'purchase', { value: order.totals.total, method: order.paymentMethod });
  }, [order]);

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
  const isPickup = order.fulfilment?.mode === 'pickup';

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
        {order.status === 'cancelled' && <Badge variant="destructive">Cancelled</Badge>}
        {order.refund && (
          <Badge variant="accent">
            {order.refund.status === 'full' ? 'Refunded' : 'Partially refunded'} ·{' '}
            {formatInr(order.refund.amount)}
          </Badge>
        )}
      </div>

      {awaiting && (
        <p className="mt-4 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          Waiting for Razorpay to confirm the payment via server webhook. This page updates
          automatically.
        </p>
      )}

      <OrderTracker order={order} />

      <div className="mt-8 grid gap-6 md:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <section className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between gap-2 border-b border-border p-4">
              <h2 className="font-semibold">Tax invoice</h2>
              <span className="text-xs text-muted-foreground">
                {new Date(order.createdAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">Product</th>
                    <th className="px-4 py-2 text-center font-medium">Qty</th>
                    <th className="px-4 py-2 text-right font-medium">Unit price</th>
                    <th className="px-4 py-2 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((it) => (
                    <tr key={it.sku} className="border-t border-border align-top">
                      <td className="px-4 py-3">
                        <p className="font-medium">{it.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {it.brand} · {it.color} · {it.ramGb}GB/{it.storageGb}GB
                        </p>
                      </td>
                      <td className="px-4 py-3 text-center tabular-nums">{it.qty}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatInr(it.unitPrice)}</td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums">
                        {formatInr(it.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="rounded-xl border border-border bg-card p-4 text-sm">
            <h2 className="mb-2 font-semibold">{isPickup ? 'Store pickup' : 'Billing & delivery'}</h2>
            {isPickup ? (
              <>
                <p className="font-medium">{order.fulfilment?.storeName}</p>
                <p className="text-muted-foreground">
                  {order.address.line1}, {order.address.city}, {order.address.state} -{' '}
                  {order.address.pincode}
                </p>
                {order.fulfilment?.slot && (
                  <p className="mt-2">
                    <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                      Appointment: {order.fulfilment.slot}
                    </span>
                  </p>
                )}
                <p className="mt-2 text-xs text-muted-foreground">
                  Bring a valid ID and this order number to collect your phone.
                </p>
              </>
            ) : (
              <>
                <p className="font-medium">{order.address.name}</p>
                <p className="text-muted-foreground">
                  {order.address.line1}
                  {order.address.line2 ? `, ${order.address.line2}` : ''}, {order.address.city},{' '}
                  {order.address.state} - {order.address.pincode}
                  <br />
                  Phone: {order.address.phone}
                </p>
              </>
            )}
          </section>
        </div>

        <div className="space-y-3">
          <OrderSummary totals={order.totals} />
          <RefundPayoutPanel order={order} onUpdated={setOrder} />
          <RefundTracker order={order} />
          <ReturnPanel order={order} onUpdated={setOrder} />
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
