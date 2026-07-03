'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/auth';
import { useCart } from '@/providers/cart';
import { addressApi, buybackApi, orderApi, paymentApi, pickupApi } from '@/lib/client-api';
import { track } from '@/lib/analytics';
import { OrderSummary } from './order-summary';
import { Button, buttonVariants } from '@/components/ui/button';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  AddressDto,
  AddressInput,
  BuybackRequestDto,
  OrderTotals,
  PaymentMethod,
  PickupOptionsDto,
} from '@mobile-planet/types';

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  order_id: string;
  name: string;
  description?: string;
  handler: (r: unknown) => void;
  theme?: { color?: string };
  modal?: { ondismiss?: () => void };
  prefill?: { contact?: string };
  config?: {
    display: {
      blocks: Record<string, { name: string; instruments: { method: string }[] }>;
      sequence: string[];
      preferences: { show_default_blocks: boolean };
    };
  };
}
declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => { open: () => void };
  }
}

function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

const emptyForm = (phone: string): AddressInput => ({
  name: '',
  phone,
  line1: '',
  city: '',
  state: 'Maharashtra',
  pincode: '',
});

export function CheckoutView() {
  const { isAuthed, hydrated, user } = useAuth();
  const { cart, refresh, applyCoupon, removeCoupon } = useCart();
  const router = useRouter();

  const [addresses, setAddresses] = useState<AddressDto[]>([]);
  const [selected, setSelected] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cod');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<AddressInput>(emptyForm(user?.mobile?.replace('+91', '') ?? ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [buybacks, setBuybacks] = useState<BuybackRequestDto[]>([]);
  const [selectedBuyback, setSelectedBuyback] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);

  // Fulfilment: courier delivery vs in-store pickup with an appointment.
  const [fulfilMode, setFulfilMode] = useState<'delivery' | 'pickup'>('delivery');
  const [pickupPincode, setPickupPincode] = useState('');
  const [pickupOptions, setPickupOptions] = useState<PickupOptionsDto | null>(null);
  const [pickupStoreId, setPickupStoreId] = useState('');
  const [pickupSlot, setPickupSlot] = useState('');
  const [pickupLoading, setPickupLoading] = useState(false);

  useEffect(() => {
    if (hydrated && !isAuthed) router.replace('/login?next=/checkout');
  }, [hydrated, isAuthed, router]);

  // Conversion funnel: fire once when checkout opens with items in the cart.
  useEffect(() => {
    if (cart && cart.items.length > 0) track('begin_checkout', { value: cart.totals.total });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart !== null]);

  useEffect(() => {
    if (!isAuthed) return;
    void addressApi.list().then((r) => {
      setAddresses(r.data);
      const def = r.data.find((a) => a.isDefault) ?? r.data[0];
      if (def) {
        setSelected(def.id);
        setPickupPincode((p) => p || def.pincode); // prefill the store finder
      }
      if (r.data.length === 0) setShowForm(true);
    });
    void buybackApi.applicable().then((r) => setBuybacks(r.data));
  }, [isAuthed]);

  const setField = (k: keyof AddressInput, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const saveAddress = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await addressApi.create({ ...form, isDefault: addresses.length === 0 });
      setAddresses((prev) => [r.data, ...prev]);
      setSelected(r.data.id);
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save address');
    } finally {
      setBusy(false);
    }
  };

  const applyCouponHandler = async (e: FormEvent) => {
    e.preventDefault();
    setCouponError(null);
    try {
      await applyCoupon(couponCode.trim());
      setCouponCode('');
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon');
    }
  };

  const findStores = async (e: FormEvent) => {
    e.preventDefault();
    if (!cart || cart.items.length === 0) return;
    setPickupLoading(true);
    setError(null);
    try {
      const r = await pickupApi(pickupPincode, cart.items.map((i) => i.sku));
      setPickupOptions(r.data);
      const firstAvailable = r.data.stores.find((s) => s.available);
      setPickupStoreId(firstAvailable?.store.id ?? '');
      setPickupSlot('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not find stores');
    } finally {
      setPickupLoading(false);
    }
  };

  const placeOrder = async () => {
    if (fulfilMode === 'delivery' && !selected) {
      setError('Please select a delivery address');
      return;
    }
    if (fulfilMode === 'pickup' && (!pickupStoreId || !pickupSlot)) {
      setError('Pick a store and an appointment slot');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { data: order } = await orderApi.create({
        ...(fulfilMode === 'pickup'
          ? { pickup: { storeId: pickupStoreId, slot: pickupSlot } }
          : { addressId: selected }),
        paymentMethod: method,
        ...(selectedBuyback ? { buybackRequestId: selectedBuyback } : {}),
      });
      // COD, or Razorpay keys not configured → straight to the order page.
      if (method === 'cod' || !order.razorpay?.keyId) {
        await refresh();
        router.push(`/order/${order.id}`);
        return;
      }
      const ok = await loadRazorpay();
      const R = window.Razorpay;
      if (!ok || !R) {
        router.push(`/order/${order.id}`);
        return;
      }
      const rz = new R({
        key: order.razorpay.keyId,
        amount: order.razorpay.amount,
        currency: 'INR',
        order_id: order.razorpay.orderId,
        name: 'Mobile Planet',
        description: `Order ${order.orderNo}`,
        theme: { color: '#15803d' },
        // Pin UPI to the top of the modal (India-first), keeping the default
        // method blocks below. Razorpay silently hides the block if UPI is not
        // enabled on the merchant account (Dashboard → Payment Methods).
        config: {
          display: {
            blocks: { upi: { name: 'Pay via UPI', instruments: [{ method: 'upi' }] } },
            sequence: ['block.upi'],
            preferences: { show_default_blocks: true },
          },
        },
        // Success: confirm server-side via the signature Razorpay hands back,
        // so the order flips to paid immediately (the webhook is the backstop).
        handler: (r) => {
          void (async () => {
            const p = r as {
              razorpay_order_id?: string;
              razorpay_payment_id?: string;
              razorpay_signature?: string;
            };
            try {
              if (p.razorpay_order_id && p.razorpay_payment_id && p.razorpay_signature) {
                await paymentApi.verifyRazorpay({
                  razorpayOrderId: p.razorpay_order_id,
                  razorpayPaymentId: p.razorpay_payment_id,
                  signature: p.razorpay_signature,
                });
              }
            } catch {
              // Verification failed client-side — the webhook will settle it.
            }
            await refresh();
            router.push(`/order/${order.id}`);
          })();
        },
        modal: { ondismiss: () => router.push(`/order/${order.id}`) },
        ...(user?.mobile ? { prefill: { contact: user.mobile } } : {}),
      });
      rz.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place order');
      setBusy(false);
    }
  };

  if (!hydrated || !isAuthed) {
    return <main className="container mx-auto px-4 py-16 text-muted-foreground">Loading…</main>;
  }
  if (cart && cart.items.length === 0) {
    return (
      <main className="container mx-auto flex flex-col items-center gap-4 px-4 py-20 text-center">
        <p className="text-muted-foreground">Your cart is empty.</p>
        <Link href="/search" className={cn(buttonVariants({ variant: 'primary' }))}>
          Browse phones
        </Link>
      </main>
    );
  }

  const inputCls =
    'h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';

  const bbSelected = buybacks.find((b) => b.id === selectedBuyback);
  const credit = bbSelected ? (bbSelected.revisedQuote?.amount ?? bbSelected.quote.finalQuote) : 0;
  const cappedCredit = cart ? Math.min(credit, cart.totals.total) : 0;
  const displayTotals: OrderTotals | null = cart
    ? { ...cart.totals, buybackAdjustment: cappedCredit, total: cart.totals.total - cappedCredit }
    : null;

  return (
    <main id="main" className="container mx-auto px-4 py-8">
      <h1 className="mb-6 text-2xl font-extrabold">Checkout</h1>
      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section>
            <h2 className="mb-3 font-semibold">How would you like to get it?</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  { mode: 'delivery', title: 'Home delivery', desc: 'Courier to your address' },
                  { mode: 'pickup', title: 'Store pickup', desc: 'Collect at a nearby store' },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.mode}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-lg border p-3',
                    fulfilMode === opt.mode ? 'border-primary bg-primary/5' : 'border-border',
                  )}
                >
                  <input
                    type="radio"
                    name="fulfil"
                    className="mt-1 cursor-pointer accent-[hsl(var(--primary))]"
                    checked={fulfilMode === opt.mode}
                    onChange={() => setFulfilMode(opt.mode)}
                  />
                  <span className="text-sm">
                    <span className="font-semibold">{opt.title}</span>
                    <br />
                    <span className="text-muted-foreground">{opt.desc}</span>
                  </span>
                </label>
              ))}
            </div>
          </section>

          {fulfilMode === 'pickup' && (
            <section>
              <h2 className="mb-3 font-semibold">Pick a store</h2>
              <form onSubmit={findStores} className="flex gap-2">
                <input
                  className={cn(inputCls, 'w-40')}
                  inputMode="numeric"
                  placeholder="Your pincode"
                  value={pickupPincode}
                  onChange={(e) => setPickupPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  aria-label="Pincode"
                />
                <Button type="submit" size="sm" variant="outline" disabled={pickupLoading || pickupPincode.length !== 6}>
                  {pickupLoading ? 'Searching…' : 'Find stores'}
                </Button>
              </form>

              {pickupOptions && (
                <div className="mt-3 space-y-2">
                  {pickupOptions.stores.map(({ store, available, unavailableSkus }) => (
                    <label
                      key={store.id}
                      className={cn(
                        'flex items-start gap-3 rounded-lg border p-3',
                        !available && 'opacity-60',
                        available && 'cursor-pointer',
                        pickupStoreId === store.id ? 'border-primary bg-primary/5' : 'border-border',
                      )}
                    >
                      <input
                        type="radio"
                        name="pickupStore"
                        className="mt-1 cursor-pointer accent-[hsl(var(--primary))]"
                        disabled={!available}
                        checked={pickupStoreId === store.id}
                        onChange={() => setPickupStoreId(store.id)}
                      />
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="font-semibold">{store.name}</span>
                        <br />
                        <span className="text-muted-foreground">
                          {store.address}, {store.city} - {store.pincode}
                          {store.hours ? ` · ${store.hours}` : ''}
                        </span>
                      </span>
                      <span
                        className={cn(
                          'shrink-0 rounded px-2 py-0.5 text-xs font-medium',
                          available ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
                        )}
                      >
                        {available
                          ? 'Available'
                          : `${unavailableSkus.length} item${unavailableSkus.length > 1 ? 's' : ''} unavailable`}
                      </span>
                    </label>
                  ))}
                  {pickupOptions.stores.every((s) => !s.available) && (
                    <p className="text-sm text-muted-foreground">
                      No store has all your items in stock — try home delivery instead.
                    </p>
                  )}

                  {pickupStoreId && (
                    <div className="pt-2">
                      <p className="mb-1 text-sm font-medium">Pickup appointment</p>
                      <select
                        className={cn(inputCls, 'cursor-pointer sm:max-w-xs')}
                        value={pickupSlot}
                        onChange={(e) => setPickupSlot(e.target.value)}
                        aria-label="Appointment slot"
                      >
                        <option value="">Choose a slot…</option>
                        {pickupOptions.slots.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Bring a valid ID and your order number to collect the phone.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {fulfilMode === 'delivery' && (
          <section>
            <h2 className="mb-3 font-semibold">Delivery address</h2>
            <div className="space-y-2">
              {addresses.map((a) => (
                <label
                  key={a.id}
                  className={cn(
                    'flex cursor-pointer gap-3 rounded-lg border p-3',
                    selected === a.id ? 'border-primary bg-primary/5' : 'border-border',
                  )}
                >
                  <input
                    type="radio"
                    name="address"
                    className="mt-1 cursor-pointer accent-[hsl(var(--primary))]"
                    checked={selected === a.id}
                    onChange={() => setSelected(a.id)}
                  />
                  <span className="text-sm">
                    <span className="font-semibold">
                      {a.name} · {a.phone}
                    </span>
                    <br />
                    {a.line1}
                    {a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} - {a.pincode}
                  </span>
                </label>
              ))}
            </div>

            {showForm ? (
              <form onSubmit={saveAddress} className="mt-3 grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-2">
                <input className={inputCls} placeholder="Full name" value={form.name} onChange={(e) => setField('name', e.target.value)} required />
                <input className={inputCls} placeholder="Phone" value={form.phone} onChange={(e) => setField('phone', e.target.value)} required />
                <input className={cn(inputCls, 'sm:col-span-2')} placeholder="Address line 1" value={form.line1} onChange={(e) => setField('line1', e.target.value)} required />
                <input className={inputCls} placeholder="City" value={form.city} onChange={(e) => setField('city', e.target.value)} required />
                <input className={inputCls} placeholder="State" value={form.state} onChange={(e) => setField('state', e.target.value)} required />
                <input className={inputCls} placeholder="Pincode" value={form.pincode} onChange={(e) => setField('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))} required />
                <div className="flex gap-2 sm:col-span-2">
                  <Button type="submit" size="sm" disabled={busy}>Save address</Button>
                  {addresses.length > 0 && (
                    <Button type="button" size="sm" variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
                  )}
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="mt-3 cursor-pointer text-sm font-medium text-accent hover:underline"
              >
                + Add a new address
              </button>
            )}
          </section>
          )}

          <section>
            <h2 className="mb-3 font-semibold">Payment method</h2>
            <div className="space-y-2">
              {(['cod', 'razorpay'] as PaymentMethod[]).map((m) => (
                <label
                  key={m}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm',
                    method === m ? 'border-primary bg-primary/5' : 'border-border',
                  )}
                >
                  <input
                    type="radio"
                    name="method"
                    className="cursor-pointer accent-[hsl(var(--primary))]"
                    checked={method === m}
                    onChange={() => setMethod(m)}
                  />
                  {m === 'cod' ? 'Cash on Delivery' : 'Pay online (Razorpay)'}
                </label>
              ))}
            </div>
          </section>

          <section>
            <h2 className="mb-3 font-semibold">Have a coupon?</h2>
            {cart?.totals.couponCode ? (
              <div className="flex items-center justify-between rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm">
                <span>
                  <span className="font-semibold text-primary">{cart.totals.couponCode}</span> applied
                  {cart.totals.discount > 0 && (
                    <span className="text-muted-foreground"> · you save {formatInr(cart.totals.discount)}</span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => void removeCoupon()}
                  className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-destructive"
                >
                  Remove
                </button>
              </div>
            ) : (
              <form onSubmit={applyCouponHandler} className="flex gap-2">
                <input
                  className={cn(inputCls, 'flex-1 uppercase')}
                  placeholder="Enter coupon code"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  aria-label="Coupon code"
                />
                <Button type="submit" size="sm" variant="outline" disabled={!couponCode.trim()}>
                  Apply
                </Button>
              </form>
            )}
            {couponError && <p className="mt-2 text-sm text-destructive">{couponError}</p>}
          </section>

          {buybacks.length > 0 && (
            <section>
              <h2 className="mb-3 font-semibold">Trade-in credit</h2>
              <div className="space-y-2">
                <label
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm',
                    !selectedBuyback ? 'border-primary bg-primary/5' : 'border-border',
                  )}
                >
                  <input
                    type="radio"
                    name="bb"
                    className="cursor-pointer accent-[hsl(var(--primary))]"
                    checked={!selectedBuyback}
                    onChange={() => setSelectedBuyback('')}
                  />
                  Don&apos;t apply a trade-in
                </label>
                {buybacks.map((b) => {
                  const amt = b.revisedQuote?.amount ?? b.quote.finalQuote;
                  return (
                    <label
                      key={b.id}
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3 text-sm',
                        selectedBuyback === b.id ? 'border-primary bg-primary/5' : 'border-border',
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="bb"
                          className="cursor-pointer accent-[hsl(var(--primary))]"
                          checked={selectedBuyback === b.id}
                          onChange={() => setSelectedBuyback(b.id)}
                        />
                        {b.device.model} · {b.device.variant}
                      </span>
                      <span className="font-semibold text-primary tabular-nums">
                        - {formatInr(amt)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        <div className="space-y-4">
          {displayTotals && <OrderSummary totals={displayTotals} />}
          <Button type="button" className="w-full" onClick={placeOrder} disabled={busy}>
            {busy ? 'Placing order…' : method === 'cod' ? 'Place order' : 'Pay & place order'}
          </Button>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <p className="text-xs text-muted-foreground">
            Online payments are confirmed by Razorpay&apos;s server webhook before your order is
            fulfilled.
          </p>
        </div>
      </div>
    </main>
  );
}
