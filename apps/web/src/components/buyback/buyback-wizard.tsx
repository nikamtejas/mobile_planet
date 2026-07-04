'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import {
  BUYBACK_QUESTIONS,
  type AddressDto,
  type BrandDto,
  type BuybackAnswers,
  type BuybackModelDto,
  type BuybackQuoteDto,
  type BuybackVariantDto,
  type FulfilmentMode,
  type PayoutMode,
} from '@mobile-planet/types';
import { useAuth } from '@/providers/auth';
import { addressApi, brandApi, buybackApi } from '@/lib/client-api';
import { track } from '@/lib/analytics';
import { Button, buttonVariants } from '@/components/ui/button';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';

type Step = 'brand' | 'model' | 'variant' | 'questions' | 'quote' | 'done';

export function BuybackWizard() {
  const { isAuthed } = useAuth();
  const router = useRouter();

  const [step, setStep] = useState<Step>('brand');
  const [brands, setBrands] = useState<BrandDto[]>([]);
  const [brand, setBrand] = useState('');
  const [modelQuery, setModelQuery] = useState('');
  const [models, setModels] = useState<BuybackModelDto[]>([]);
  const [modelSlug, setModelSlug] = useState('');
  const [variants, setVariants] = useState<BuybackVariantDto[]>([]);
  const [sku, setSku] = useState('');
  const [answers, setAnswers] = useState<BuybackAnswers>({});
  const [quote, setQuote] = useState<BuybackQuoteDto | null>(null);
  const [payout, setPayout] = useState<PayoutMode>('adjust');
  const [fulfilMode, setFulfilMode] = useState<FulfilmentMode>('dropoff');
  const [slot, setSlot] = useState('');
  const [addresses, setAddresses] = useState<AddressDto[]>([]);
  const [addressId, setAddressId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void brandApi.list().then((r) => setBrands(r.data));
  }, []);

  useEffect(() => {
    if (!brand) return;
    const t = setTimeout(() => {
      void buybackApi.models(brand, modelQuery || undefined).then((r) => setModels(r.data));
    }, 150);
    return () => clearTimeout(t);
  }, [brand, modelQuery]);

  useEffect(() => {
    if (isAuthed) void addressApi.list().then((r) => setAddresses(r.data));
  }, [isAuthed]);

  const allAnswered = BUYBACK_QUESTIONS.every((q) => answers[q.key]);

  const getQuote = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await buybackApi.quote(sku, answers);
      setQuote(r.data);
      track('buyback_quote', { sku, value: r.data.finalQuote });
      setStep('quote');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not compute quote');
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!isAuthed) {
      router.push('/login?next=/buyback');
      return;
    }
    if (!slot) {
      setError('Please choose a slot');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await buybackApi.create({
        sku,
        answers,
        payout: { mode: payout },
        fulfilment: {
          mode: fulfilMode,
          slot,
          ...(fulfilMode === 'pickup' && addressId ? { addressId } : {}),
        },
      });
      setStep('done');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not schedule');
    } finally {
      setBusy(false);
    }
  };

  const chip = (active: boolean) =>
    cn(
      'cursor-pointer rounded-lg border px-4 py-2 text-sm transition-colors',
      active ? 'border-primary bg-primary/10 font-semibold' : 'border-border hover:bg-muted',
    );

  if (step === 'done') {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <CheckCircle2 className="h-12 w-12 text-primary" aria-hidden />
        <h2 className="text-xl font-bold">Trade-in scheduled!</h2>
        <p className="text-muted-foreground">
          We&apos;ll {fulfilMode === 'pickup' ? 'pick up your device' : 'see you at drop-off'} on{' '}
          {slot}.
          {payout === 'adjust'
            ? ' Once we inspect it and confirm the value, the amount unlocks as a credit you can apply at checkout on your next phone.'
            : ' Your cash payout is made after a quick inspection.'}
        </p>
        <div className="flex gap-3">
          <Link href="/account/buyback" className={cn(buttonVariants({ variant: 'primary' }))}>
            View my trade-ins
          </Link>
          <Link href="/search" className={cn(buttonVariants({ variant: 'secondary' }))}>
            Shop phones
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {step !== 'brand' && (
        <button
          type="button"
          onClick={() => {
            const order: Step[] = ['brand', 'model', 'variant', 'questions', 'quote'];
            const i = order.indexOf(step);
            if (i > 0) setStep(order[i - 1] as Step);
          }}
          className="inline-flex cursor-pointer items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Back
        </button>
      )}

      {step === 'brand' && (
        <section>
          <h2 className="mb-3 font-semibold">1. Pick your phone&apos;s brand</h2>
          <div className="flex flex-wrap gap-2">
            {brands.map((b) => (
              <button
                key={b.id}
                type="button"
                className={chip(brand === b.slug)}
                onClick={() => {
                  setBrand(b.slug);
                  setModelQuery('');
                  setStep('model');
                }}
              >
                {b.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 'model' && (
        <section>
          <h2 className="mb-3 font-semibold">2. Which model?</h2>
          <input
            autoFocus
            className="mb-3 h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            placeholder="Search your model…"
            value={modelQuery}
            onChange={(e) => setModelQuery(e.target.value)}
          />
          <div className="flex flex-col gap-2">
            {models.map((m) => (
              <button
                key={m.productId}
                type="button"
                className={cn(chip(modelSlug === m.slug), 'text-left')}
                onClick={() => {
                  setModelSlug(m.slug);
                  void buybackApi.variants(m.slug).then((r) => setVariants(r.data));
                  setStep('variant');
                }}
              >
                {m.model}
              </button>
            ))}
            {models.length === 0 && (
              <p className="text-sm text-muted-foreground">No matches — try a different search.</p>
            )}
          </div>
        </section>
      )}

      {step === 'variant' && (
        <section>
          <h2 className="mb-3 font-semibold">3. Pick the variant</h2>
          <div className="flex flex-col gap-2">
            {variants.map((v) => (
              <button
                key={v.sku}
                type="button"
                className={cn(chip(sku === v.sku), 'flex items-center justify-between text-left')}
                onClick={() => {
                  setSku(v.sku);
                  setStep('questions');
                }}
              >
                <span>{v.variant}</span>
                <span className="text-xs text-muted-foreground">up to {formatInr(v.base)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 'questions' && (
        <section className="space-y-5">
          <h2 className="font-semibold">4. Condition check</h2>
          {BUYBACK_QUESTIONS.map((q) => (
            <div key={q.key}>
              <p className="mb-2 text-sm font-medium">{q.label}</p>
              <div className="flex flex-wrap gap-2">
                {q.options.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    className={chip(answers[q.key] === o.value)}
                    onClick={() => setAnswers((a) => ({ ...a, [q.key]: o.value }))}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <Button type="button" disabled={!allAnswered || busy} onClick={getQuote}>
            {busy ? 'Calculating…' : 'Get instant quote'}
          </Button>
        </section>
      )}

      {step === 'quote' && quote && (
        <section className="space-y-5">
          <div className="rounded-xl border border-border bg-card p-6">
            <p className="text-sm text-muted-foreground">
              {quote.brand} {quote.model} · {quote.variant}
            </p>
            <p className="mt-1 text-3xl font-extrabold text-primary tabular-nums">
              Up to {formatInr(quote.finalQuote)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              This is an estimate. The final price is confirmed after inspection and may change if any
              issue is found.
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Quote valid till {new Date(quote.expiresAt).toLocaleString('en-IN')}
            </p>
            <div className="mt-4 space-y-1 text-sm">
              <div className="flex justify-between">
                <span>Base value</span>
                <span className="tabular-nums">{formatInr(quote.base)}</span>
              </div>
              {quote.deductions.map((d) => (
                <div key={d.label} className="flex justify-between text-muted-foreground">
                  <span>{d.label}</span>
                  <span className="tabular-nums">- {formatInr(d.amount)}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium">How would you like to be paid?</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={chip(payout === 'adjust')} onClick={() => setPayout('adjust')}>
                Adjust against a new phone
              </button>
              <button type="button" className={chip(payout === 'cash')} onClick={() => setPayout('cash')}>
                Cash payout
              </button>
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium">Hand over your device</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={chip(fulfilMode === 'pickup')} onClick={() => setFulfilMode('pickup')}>
                Home pickup
              </button>
              <button type="button" className={chip(fulfilMode === 'dropoff')} onClick={() => setFulfilMode('dropoff')}>
                Store drop-off
              </button>
            </div>
            <input
              type="datetime-local"
              className="mt-3 h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={slot}
              onChange={(e) => setSlot(e.target.value)}
            />
            {fulfilMode === 'pickup' && isAuthed && addresses.length > 0 && (
              <select
                className="mt-3 block h-10 w-full max-w-md cursor-pointer rounded-md border border-input bg-background px-2 text-sm"
                value={addressId}
                onChange={(e) => setAddressId(e.target.value)}
              >
                <option value="">Select pickup address</option>
                {addresses.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.line1}, {a.city} - {a.pincode}
                  </option>
                ))}
              </select>
            )}
          </div>

          <Button type="button" disabled={busy} onClick={submit}>
            {busy ? 'Scheduling…' : isAuthed ? 'Confirm & schedule' : 'Log in to schedule'}
          </Button>
        </section>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
