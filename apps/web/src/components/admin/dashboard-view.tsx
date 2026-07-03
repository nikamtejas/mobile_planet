'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { useAuth } from '@/providers/auth';
import { dashboardApi, settingsAdminApi } from '@/lib/client-api';
import { Button } from '@/components/ui/button';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { DashboardDto } from '@mobile-planet/types';

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-extrabold">{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

/** Store policy card — the return window customers get after delivery. */
function PolicyCard() {
  const { user } = useAuth();
  const isAdmin = user?.roles.includes('admin') ?? false;
  const [days, setDays] = useState('');
  const [saved, setSaved] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    void settingsAdminApi
      .get()
      .then((r) => {
        setSaved(r.data.returnWindowDays);
        setDays(String(r.data.returnWindowDays));
      })
      .catch(() => undefined);
  }, [isAdmin]);

  if (!isAdmin) return null;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await settingsAdminApi.update({ returnWindowDays: Number(days) });
      setSaved(r.data.returnWindowDays);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-bold">
        <RotateCcw className="h-4 w-4" aria-hidden />
        Return policy
      </h2>
      <p className="mb-3 text-xs text-muted-foreground">
        Customers can request a refund or exchange within this many days after delivery. Currently:{' '}
        <span className="font-semibold text-foreground">{saved ?? '…'} days</span>.
      </p>
      <form onSubmit={save} className="flex items-center gap-2">
        <input
          className="h-9 w-20 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          inputMode="numeric"
          value={days}
          onChange={(e) => setDays(e.target.value.replace(/\D/g, '').slice(0, 2))}
          aria-label="Return window in days"
        />
        <span className="text-sm text-muted-foreground">days</span>
        <Button type="submit" size="sm" disabled={busy || !days || Number(days) === saved}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </form>
      {err && <p className="mt-2 text-xs text-destructive">{err}</p>}
    </section>
  );
}

export function DashboardView() {
  const [data, setData] = useState<DashboardDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dashboardApi
      .get()
      .then((r) => setData(r.data))
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'));
  }, []);

  if (error) return <p className="py-12 text-center text-destructive">{error}</p>;
  if (!data) return <p className="py-12 text-center text-muted-foreground">Loading dashboard…</p>;

  const maxRev = Math.max(1, ...data.salesByDay.map((d) => d.revenue));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold">Dashboard</h1>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Orders" value={String(data.totals.orders)} sub="paid + COD in fulfilment" />
        <Kpi label="Revenue" value={formatInr(data.totals.revenue)} sub="all-time, paid + COD" />
        <Kpi label="Buyback value" value={formatInr(data.buyback.value)} sub={`${data.buyback.total} requests`} />
        <Kpi label="Pending reviews" value={String(data.totals.pendingReviews)} />
      </div>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="mb-3 text-sm font-bold">Sales — last 14 days</h2>
        <div className="flex items-end gap-1">
          {data.salesByDay.map((d) => (
            <div key={d.date} className="group flex flex-1 flex-col items-center justify-end">
              {d.orders > 0 && (
                <span className="mb-0.5 text-[10px] font-bold tabular-nums text-primary">
                  {d.orders}
                </span>
              )}
              {/* Pixel heights: a % here resolves against an auto-height column and
                  collapses to 0, so the bars never render. 140px = chart area. */}
              <div
                className={cn(
                  'w-full rounded-t transition-colors',
                  d.revenue > 0 ? 'bg-primary/80 group-hover:bg-primary' : 'bg-muted',
                )}
                style={{
                  height: d.revenue > 0 ? Math.max(4, Math.round((d.revenue / maxRev) * 140)) : 2,
                }}
                title={`${d.date}: ${formatInr(d.revenue)} · ${d.orders} orders`}
              />
              <span className="mt-1 text-[9px] text-muted-foreground">{d.date.slice(8)}</span>
            </div>
          ))}
        </div>
      </section>

      <PolicyCard />

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold">Top products</h2>
          {data.topProducts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No sales yet.</p>
          ) : (
            <ul className="space-y-2">
              {data.topProducts.map((p) => (
                <li key={p.slug} className="flex items-center justify-between gap-2 text-sm">
                  <Link href={`/products/${p.slug}`} className="truncate hover:underline">
                    {p.title}
                  </Link>
                  <span className="shrink-0 text-muted-foreground">
                    {p.qty} · {formatInr(p.revenue)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold">Buyback by status</h2>
          <ul className="space-y-1 text-sm">
            {Object.entries(data.buyback.byStatus).length === 0 ? (
              <p className="text-sm text-muted-foreground">No buyback requests.</p>
            ) : (
              Object.entries(data.buyback.byStatus).map(([s, n]) => (
                <li key={s} className="flex items-center justify-between">
                  <span className="capitalize text-muted-foreground">{s}</span>
                  <span className="font-medium">{n}</span>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold">
          <AlertTriangle className="h-4 w-4 text-amber-500" aria-hidden />
          Low-stock alerts (≤ 5)
        </h2>
        {data.lowStock.length === 0 ? (
          <p className="text-sm text-muted-foreground">All variants are well stocked.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {data.lowStock.map((v) => (
              <li
                key={v.sku}
                className={cn(
                  'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm',
                  v.stock === 0 ? 'border-destructive/40 bg-destructive/5' : 'border-border',
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{v.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{v.sku}</span>
                </span>
                <span className={cn('shrink-0 font-bold', v.stock === 0 && 'text-destructive')}>
                  {v.stock}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
