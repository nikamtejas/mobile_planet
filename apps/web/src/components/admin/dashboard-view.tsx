'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { dashboardApi } from '@/lib/client-api';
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
        <div className="flex h-40 items-end gap-1">
          {data.salesByDay.map((d) => (
            <div key={d.date} className="group relative flex flex-1 flex-col items-center justify-end">
              <div
                className="w-full rounded-t bg-primary/80 transition-colors group-hover:bg-primary"
                style={{ height: `${(d.revenue / maxRev) * 100}%` }}
                title={`${d.date}: ${formatInr(d.revenue)} · ${d.orders} orders`}
              />
              <span className="mt-1 text-[9px] text-muted-foreground">{d.date.slice(8)}</span>
            </div>
          ))}
        </div>
      </section>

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
