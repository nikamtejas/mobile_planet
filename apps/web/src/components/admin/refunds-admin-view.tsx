'use client';

import { useCallback, useEffect, useState } from 'react';
import { ordersAdminApi } from '@/lib/client-api';
import { RefundRecords, ReturnAdminPanel } from '@/components/admin/refund-widgets';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatInr, orderItemsLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { OrderDto, PaginationMeta, RefundQueueSummaryDto } from '@mobile-planet/types';

const inputCls =
  'h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';

const STAGES = [
  { value: 'requested', label: 'Return requested' },
  { value: 'awaiting_item', label: 'Awaiting item' },
  { value: 'processing', label: 'Refund in progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'failed', label: 'Failed' },
] as const;

/** One case in the queue: the order header + its return and refund panels. */
function RefundCase({ order, onChanged }: { order: OrderDto; onChanged: () => void }) {
  return (
    <li className="space-y-3 rounded-xl border border-border bg-card p-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{orderItemsLabel(order.items)}</p>
          <p className="truncate text-xs text-muted-foreground">
            <span className="font-mono">{order.orderNo}</span> ·{' '}
            {order.customer?.name || order.customer?.mobile || 'customer'} ·{' '}
            {new Date(order.createdAt).toLocaleDateString('en-IN')}
          </p>
        </div>
        <span className="text-sm font-semibold">{formatInr(order.totals.total)}</span>
        <span className="text-xs uppercase text-muted-foreground">{order.paymentMethod}</span>
        <Badge variant="outline">{order.status}</Badge>
        {order.refund && (
          <Badge variant="accent">
            {order.refund.status === 'full' ? 'refunded' : 'partial'} {formatInr(order.refund.amount)}
          </Badge>
        )}
      </div>
      <ReturnAdminPanel order={order} onChanged={onChanged} />
      <RefundRecords order={order} onChanged={onChanged} />
    </li>
  );
}

export function RefundsAdminView() {
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [summary, setSummary] = useState<RefundQueueSummaryDto | null>(null);
  const [page, setPage] = useState(1);
  const [stage, setStage] = useState('');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [loading, setLoading] = useState(false);

  // Debounce the order-no search box so typing doesn't fire a request per
  // keystroke — the stage filter is a discrete click, no debounce needed.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);

  const load = useCallback(() => {
    setLoading(true);
    ordersAdminApi
      .listRefunds({ page, ...(stage ? { stage } : {}), ...(debouncedQ ? { q: debouncedQ } : {}) })
      .then((r) => {
        setOrders(r.data);
        setMeta(r.meta);
        setSummary(r.summary);
      })
      .finally(() => setLoading(false));
  }, [page, stage, debouncedQ]);

  useEffect(() => {
    load();
  }, [load]);

  const pickStage = (value: string) => {
    setPage(1);
    setStage((s) => (s === value ? '' : value));
  };

  const tiles = summary
    ? ([
        { stage: 'requested', label: 'Pending returns', value: String(summary.pendingReturns) },
        { stage: 'awaiting_item', label: 'Awaiting item', value: String(summary.awaitingItem) },
        {
          stage: 'processing',
          label: 'Refunds in progress',
          value: `${summary.inProgress.count} · ${formatInr(summary.inProgress.amount)}`,
        },
        {
          stage: 'completed',
          label: 'Refunded',
          value: `${summary.completed.count} · ${formatInr(summary.completed.amount)}`,
        },
      ] as const)
    : [];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">Refunds &amp; returns</h1>

      {summary && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {tiles.map((t) => (
            <button
              key={t.stage}
              type="button"
              onClick={() => pickStage(t.stage)}
              className={cn(
                'rounded-xl border p-3 text-left transition-colors',
                stage === t.stage ? 'border-primary bg-primary/5' : 'border-border bg-card hover:bg-muted/50',
              )}
            >
              <p className="text-xs text-muted-foreground">{t.label}</p>
              <p className="mt-1 text-lg font-bold tabular-nums">{t.value}</p>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <input
          className={cn(inputCls, 'w-44')}
          placeholder="Order no…"
          value={q}
          onChange={(e) => {
            setPage(1);
            setQ(e.target.value);
          }}
        />
        <select
          className={cn(inputCls, 'cursor-pointer')}
          value={stage}
          onChange={(e) => {
            setPage(1);
            setStage(e.target.value);
          }}
        >
          <option value="">All stages</option>
          {STAGES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className="py-8 text-center text-muted-foreground">Loading…</p>
      ) : orders.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">
          {stage ? 'Nothing in this stage.' : 'No refund or return activity yet.'}
        </p>
      ) : (
        <ul className="space-y-2">
          {orders.map((o) => (
            <RefundCase key={o.id} order={o} onChanged={load} />
          ))}
        </ul>
      )}

      {meta && meta.total > 0 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <Button type="button" size="sm" variant="outline" disabled={!meta.hasPrev} onClick={() => setPage((p) => p - 1)}>
            Prev
          </Button>
          <span className="text-muted-foreground">
            Page {meta.page} / {meta.totalPages}
          </span>
          <Button type="button" size="sm" variant="outline" disabled={!meta.hasNext} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
