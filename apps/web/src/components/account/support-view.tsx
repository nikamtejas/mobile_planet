'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Headset, MessageSquare, RotateCcw, Send } from 'lucide-react';
import { useAuth } from '@/providers/auth';
import { orderApi, settingsApi, supportApi } from '@/lib/client-api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { OrderDto, SupportThreadDto } from '@mobile-planet/types';

const DAY_MS = 24 * 60 * 60 * 1000;
const inputCls =
  'w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';

function itemsLabel(o: OrderDto): string {
  const first = o.items[0]?.title ?? '';
  return o.items.length > 1 ? `${first} +${o.items.length - 1} more` : first;
}

/** Refunds & exchanges hub: pick a delivered order and request a return right
 *  here; shows request status, days left in the window, and expired orders. */
function ReturnsSection({
  orders,
  windowDays,
  onOrderUpdated,
}: {
  orders: OrderDto[];
  windowDays: number;
  onOrderUpdated: (o: OrderDto) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [type, setType] = useState<'refund' | 'exchange'>('refund');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const deliveredDaysAgo = (o: OrderDto): number | null => {
    const at = [...o.timeline].reverse().find((t) => t.status === 'delivered')?.at;
    return at ? Math.floor((Date.now() - new Date(at).getTime()) / DAY_MS) : null;
  };

  const withReturn = orders.filter((o) => o.returnRequest);
  const delivered = orders.filter(
    (o) => !o.returnRequest && o.status === 'delivered' && o.paymentStatus === 'paid',
  );
  const returnable = delivered.filter((o) => (deliveredDaysAgo(o) ?? 99) <= windowDays);
  const expired = delivered.filter((o) => (deliveredDaysAgo(o) ?? 99) > windowDays);

  if (withReturn.length === 0 && delivered.length === 0) {
    return (
      <section className="rounded-xl border border-border bg-card p-6 text-center">
        <RotateCcw className="mx-auto mb-2 h-8 w-8 text-muted-foreground" aria-hidden />
        <p className="text-sm text-muted-foreground">
          Nothing to return yet — refunds and exchanges open once an order is delivered, for{' '}
          {windowDays} days.
        </p>
        <Link href="/account/orders" className="mt-2 inline-block text-sm text-accent underline">
          View your orders
        </Link>
      </section>
    );
  }

  const submit = async (e: FormEvent, o: OrderDto) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      // The quick form here defaults to courier pickup; store drop-off is
      // offered on the order page where the store/slot pickers live.
      const { data } = await orderApi.requestReturn(o.id, { type, reason, method: 'pickup' });
      onOrderUpdated(data);
      setOpenId(null);
      setReason('');
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Could not submit the request');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <p className="mb-3 text-xs text-muted-foreground">
        Returns are accepted within {windowDays} days of delivery.
      </p>
      <ul className="space-y-2 text-sm">
        {withReturn.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0">
              <Link href={`/order/${o.id}`} className="font-medium hover:underline">
                {o.orderNo}
              </Link>
              <span className="block truncate text-xs text-muted-foreground">{itemsLabel(o)}</span>
            </span>
            <span className="flex items-center gap-2">
              <Badge
                variant={
                  o.returnRequest!.status === 'approved'
                    ? 'success'
                    : o.returnRequest!.status === 'rejected'
                      ? 'outline'
                      : 'accent'
                }
              >
                {o.returnRequest!.type === 'exchange' ? 'Return & Buy' : 'Refund'} ·{' '}
                {o.returnRequest!.status === 'requested' ? 'under review' : o.returnRequest!.status}
              </Badge>
              {o.returnRequest!.creditCouponCode && (
                <span className="font-mono text-xs font-bold text-primary">
                  {o.returnRequest!.creditCouponCode}
                </span>
              )}
            </span>
          </li>
        ))}

        {returnable.map((o) => {
          const daysLeft = Math.max(0, windowDays - (deliveredDaysAgo(o) ?? 0));
          const isOpen = openId === o.id;
          return (
            <li key={o.id} className="rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0">
                  <Link href={`/order/${o.id}`} className="font-medium hover:underline">
                    {o.orderNo}
                  </Link>
                  <span className="block truncate text-xs text-muted-foreground">
                    {itemsLabel(o)} · {formatInr(o.totals.total)}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <Badge variant="success">{daysLeft} day{daysLeft === 1 ? '' : 's'} left</Badge>
                  {!isOpen && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setOpenId(o.id);
                        setErr(null);
                      }}
                    >
                      Refund / exchange
                    </Button>
                  )}
                </span>
              </div>
              {isOpen && (
                <form onSubmit={(e) => void submit(e, o)} className="mt-3 space-y-2 border-t border-border pt-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(
                      [
                        { v: 'refund', title: 'Refund', desc: 'Money back' },
                        { v: 'exchange', title: 'Return & Buy', desc: 'Store credit for your next phone' },
                      ] as const
                    ).map((opt) => (
                      <label
                        key={opt.v}
                        className={cn(
                          'flex cursor-pointer items-start gap-2 rounded-lg border p-2',
                          type === opt.v ? 'border-primary bg-primary/5' : 'border-border',
                        )}
                      >
                        <input
                          type="radio"
                          name={`rtype-${o.id}`}
                          className="mt-0.5 cursor-pointer accent-[hsl(var(--primary))]"
                          checked={type === opt.v}
                          onChange={() => setType(opt.v)}
                        />
                        <span className="text-xs">
                          <span className="block font-semibold">{opt.title}</span>
                          <span className="text-muted-foreground">{opt.desc}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <textarea
                    className={cn(inputCls, 'min-h-16')}
                    placeholder="What went wrong?"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    required
                  />
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={busy || reason.trim().length < 5}>
                      {busy ? 'Submitting…' : 'Submit request'}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setOpenId(null)}>
                      Cancel
                    </Button>
                  </div>
                  {err && <p className="text-xs text-destructive">{err}</p>}
                </form>
              )}
            </li>
          );
        })}

        {expired.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 opacity-70">
            <span className="min-w-0">
              <Link href={`/order/${o.id}`} className="font-medium hover:underline">
                {o.orderNo}
              </Link>
              <span className="block truncate text-xs text-muted-foreground">{itemsLabel(o)}</span>
            </span>
            <Badge variant="outline">
              delivered {deliveredDaysAgo(o)} days ago · past the {windowDays}-day window
            </Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SupportView() {
  const { hydrated, isAuthed } = useAuth();
  const router = useRouter();
  const [thread, setThread] = useState<SupportThreadDto | null>(null);
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [windowDays, setWindowDays] = useState(7);
  const [tab, setTab] = useState<'chat' | 'returns'>('chat');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (hydrated && !isAuthed) router.replace('/login?next=/account/support');
  }, [hydrated, isAuthed, router]);

  const load = useCallback(() => {
    void supportApi
      .thread()
      .then((r) => setThread(r.data))
      .catch(() => {});
  }, []);

  // Poll for staff replies while the page is open.
  useEffect(() => {
    if (!isAuthed) return;
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [isAuthed, load]);

  useEffect(() => {
    if (!isAuthed) return;
    void orderApi.list().then((r) => setOrders(r.data)).catch(() => {});
    void settingsApi.get().then((r) => setWindowDays(r.data.returnWindowDays)).catch(() => {});
  }, [isAuthed]);

  const count = thread?.messages.length ?? 0;
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [count]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    setText('');
    try {
      const r = await supportApi.send(body);
      setThread(r.data);
    } catch {
      setText(body); // restore on failure
    } finally {
      setBusy(false);
    }
  };

  if (!hydrated || !isAuthed) {
    return <main className="container mx-auto px-4 py-16 text-muted-foreground">Loading…</main>;
  }

  const messages = thread?.messages ?? [];

  return (
    <main id="main" className="container mx-auto max-w-2xl px-4 py-8">
      <Link href="/account" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Account
      </Link>
      <h1 className="text-2xl font-extrabold">Support</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        Chat with our team, or request a refund / exchange on a delivered order.
      </p>

      <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/50 p-1">
        {(
          [
            { id: 'chat', label: 'Chat', icon: MessageSquare },
            { id: 'returns', label: 'Refund / Exchange', icon: RotateCcw },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'flex cursor-pointer items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-semibold transition-colors',
              tab === t.id ? 'bg-card shadow-ds-sm' : 'text-muted-foreground hover:text-foreground',
            )}
            aria-pressed={tab === t.id}
          >
            <t.icon className="h-4 w-4" aria-hidden />
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'returns' && (
        <ReturnsSection
          orders={orders}
          windowDays={windowDays}
          onOrderUpdated={(updated) => {
            setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
            load(); // the request lands in the chat — show it there immediately
          }}
        />
      )}

      <div className={cn('flex h-[60vh] flex-col rounded-xl border border-border bg-card', tab !== 'chat' && 'hidden')}>
        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
              <Headset className="h-8 w-8" aria-hidden />
              <p className="text-sm">Send us a message and we&apos;ll get back to you.</p>
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.sender === 'user';
              return (
                <div key={m.id} className={cn('flex flex-col', mine ? 'items-end' : 'items-start')}>
                  {!mine && <span className="mb-0.5 px-1 text-[11px] font-medium text-muted-foreground">Support</span>}
                  <div className={cn('max-w-[80%] rounded-2xl px-3 py-2 text-sm', mine ? 'bg-primary text-primary-foreground' : 'bg-muted')}>
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    <div className="mt-1 text-[10px] opacity-70">{new Date(m.createdAt).toLocaleString()}</div>
                  </div>
                </div>
              );
            })
          )}
        </div>
        <form onSubmit={send} className="flex gap-2 border-t border-border p-3">
          <input
            className="h-10 flex-1 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            placeholder="Type your message…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Message"
          />
          <Button type="submit" size="sm" disabled={busy || !text.trim()}>
            <Send className="h-4 w-4" aria-hidden /> Send
          </Button>
        </form>
      </div>
    </main>
  );
}
