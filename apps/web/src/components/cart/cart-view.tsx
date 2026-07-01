'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { useCart } from '@/providers/cart';
import { Button, buttonVariants } from '@/components/ui/button';
import { OrderSummary } from '@/components/checkout/order-summary';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';

export function CartView() {
  const { cart, setQty, remove, applyCoupon, removeCoupon } = useCart();
  const [code, setCode] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);

  const items = cart?.items ?? [];

  const onApply = async () => {
    setCouponError(null);
    try {
      await applyCoupon(code);
      setCode('');
    } catch (e) {
      setCouponError(e instanceof Error ? e.message : 'Invalid coupon');
    }
  };

  return (
    <main id="main" className="container mx-auto px-4 py-8">
      <h1 className="mb-6 text-2xl font-extrabold">Your cart</h1>

      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-20 text-center">
          <p className="text-muted-foreground">Your cart is empty.</p>
          <Link href="/search" className={cn(buttonVariants({ variant: 'primary' }))}>
            Browse phones
          </Link>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
          <ul className="space-y-4">
            {items.map((it) => (
              <li
                key={it.sku}
                className="flex gap-4 rounded-xl border border-border bg-card p-4"
              >
                <div className="flex-1">
                  <Link href={`/products/${it.productSlug}`} className="font-semibold hover:text-accent">
                    {it.title}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {it.color} · {it.ramGb}GB/{it.storageGb}GB
                  </p>
                  <p className="mt-1 font-semibold tabular-nums">{formatInr(it.unitPrice)}</p>
                  {!it.inStock && <p className="text-sm text-destructive">Out of stock</p>}
                </div>
                <div className="flex flex-col items-end justify-between">
                  <button
                    type="button"
                    onClick={() => void remove(it.sku)}
                    aria-label="Remove"
                    className="cursor-pointer text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      onClick={() => void setQty(it.sku, it.qty - 1)}
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-input hover:bg-muted"
                    >
                      <Minus className="h-3 w-3" aria-hidden />
                    </button>
                    <span className="w-6 text-center tabular-nums">{it.qty}</span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      disabled={it.qty >= it.maxQty}
                      onClick={() => void setQty(it.sku, it.qty + 1)}
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-input hover:bg-muted disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3" aria-hidden />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-card p-4">
              <label className="mb-2 block text-sm font-medium">Coupon</label>
              {cart?.totals.couponCode ? (
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-primary">{cart.totals.couponCode} applied</span>
                  <button
                    type="button"
                    onClick={() => void removeCoupon()}
                    className="cursor-pointer text-muted-foreground hover:text-destructive"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    placeholder="e.g. WELCOME10"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                  />
                  <Button type="button" variant="outline" size="sm" onClick={onApply}>
                    Apply
                  </Button>
                </div>
              )}
              {couponError && <p className="mt-2 text-sm text-destructive">{couponError}</p>}
            </div>

            {cart && <OrderSummary totals={cart.totals} />}
            <Link href="/checkout" className={cn(buttonVariants({ variant: 'primary' }), 'w-full')}>
              Proceed to checkout
            </Link>
          </div>
        </div>
      )}
    </main>
  );
}
