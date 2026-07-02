'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/auth';
import { useCart } from '@/providers/cart';
import { addressApi, buybackApi, orderApi } from '@/lib/client-api';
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

  useEffect(() => {
    if (hydrated && !isAuthed) router.replace('/login?next=/checkout');
  }, [hydrated, isAuthed, router]);

  useEffect(() => {
    if (!isAuthed) return;
    void addressApi.list().then((r) => {
      setAddresses(r.data);
      const def = r.data.find((a) => a.isDefault) ?? r.data[0];
      if (def) setSelected(def.id);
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

  const placeOrder = async () => {
    if (!selected) {
      setError('Please select a delivery address');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { data: order } = await orderApi.create({
        addressId: selected,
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
        handler: () => router.push(`/order/${order.id}`),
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
