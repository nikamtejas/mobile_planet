'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/auth';
import { buybackAdminApi } from '@/lib/client-api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BuybackPriceRuleDto, BuybackRequestDto, BuybackStatus } from '@mobile-planet/types';

const STATUSES: BuybackStatus[] = [
  'quoted',
  'scheduled',
  'inspected',
  'revised',
  'accepted',
  'rejected',
  'paid',
  'adjusted',
  'cancelled',
];

const inputCls =
  'h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';

function QueueRow({ req, onChanged }: { req: BuybackRequestDto; onChanged: () => void }) {
  const [status, setStatus] = useState<BuybackStatus>(req.status);
  const [revised, setRevised] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [grade, setGrade] = useState<'A' | 'B' | 'C'>('B');
  const [sale, setSale] = useState('');
  const [refurbSlug, setRefurbSlug] = useState<string | null>(null);
  const amt = req.revisedQuote?.amount ?? req.quote.finalQuote;

  const refurbish = async () => {
    setBusy(true);
    try {
      const r = await buybackAdminApi.refurbish(req.id, {
        grade,
        warrantyDays: 180,
        salePrice: Math.round(Number(sale) * 100),
        stock: 1,
      });
      setRefurbSlug(r.data.slug);
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const update = async () => {
    setBusy(true);
    try {
      await buybackAdminApi.updateStatus(req.id, {
        status,
        ...(status === 'revised' && revised ? { revisedQuote: Math.round(Number(revised) * 100) } : {}),
        ...(note ? { note } : {}),
      });
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">
            {req.device.model} <span className="text-muted-foreground">· {req.device.variant}</span>
          </p>
          <p className="text-sm text-muted-foreground">
            {req.payout.mode} · {req.fulfilment.mode} · {req.fulfilment.slot} · quote {formatInr(amt)}
          </p>
        </div>
        <Badge variant="outline">{req.status}</Badge>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select
          className={cn(inputCls, 'cursor-pointer')}
          value={status}
          onChange={(e) => setStatus(e.target.value as BuybackStatus)}
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        {status === 'revised' && (
          <input
            className={cn(inputCls, 'w-28')}
            inputMode="numeric"
            placeholder="Revised ₹"
            value={revised}
            onChange={(e) => setRevised(e.target.value.replace(/\D/g, ''))}
          />
        )}
        <input
          className={cn(inputCls, 'w-48')}
          placeholder="Note (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <Button type="button" size="sm" onClick={update} disabled={busy}>
          Update
        </Button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border pt-2">
        <span className="text-xs text-muted-foreground">Intake → refurb stock:</span>
        <select
          className={cn(inputCls, 'cursor-pointer')}
          value={grade}
          onChange={(e) => setGrade(e.target.value as 'A' | 'B' | 'C')}
        >
          {(['A', 'B', 'C'] as const).map((g) => (
            <option key={g} value={g}>
              Grade {g}
            </option>
          ))}
        </select>
        <input
          className={cn(inputCls, 'w-28')}
          inputMode="numeric"
          placeholder="Sale ₹"
          value={sale}
          onChange={(e) => setSale(e.target.value.replace(/\D/g, ''))}
        />
        <Button type="button" size="sm" variant="outline" onClick={refurbish} disabled={busy || !sale}>
          Create refurb stock
        </Button>
        {refurbSlug && (
          <a
            href={`/products/${refurbSlug}`}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-accent hover:underline"
          >
            view {refurbSlug}
          </a>
        )}
      </div>
    </li>
  );
}

function RuleRow({ rule, onChanged }: { rule: BuybackPriceRuleDto; onChanged: () => void }) {
  const [base, setBase] = useState(String(Math.round(rule.basePrice / 100)));
  const [active, setActive] = useState(rule.active);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await buybackAdminApi.updateRule(rule.id, { basePrice: Math.round(Number(base) * 100), active });
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3 text-sm">
      <span className="min-w-48 flex-1 font-medium">
        {rule.brand} {rule.model} · {rule.variant}
      </span>
      <label className="flex items-center gap-1">
        ₹
        <input
          className={cn(inputCls, 'w-24')}
          inputMode="numeric"
          value={base}
          onChange={(e) => setBase(e.target.value.replace(/\D/g, ''))}
        />
      </label>
      <label className="flex cursor-pointer items-center gap-1">
        <input
          type="checkbox"
          className="cursor-pointer accent-[hsl(var(--primary))]"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
        />
        active
      </label>
      <Button type="button" size="sm" variant="outline" onClick={save} disabled={busy}>
        Save
      </Button>
    </li>
  );
}

export function BuybackAdminView() {
  const { user, hydrated } = useAuth();
  const router = useRouter();
  const isAdmin = Boolean(user && (user.roles.includes('admin') || user.roles.includes('staff')));

  const [tab, setTab] = useState<'queue' | 'rules'>('queue');
  const [filter, setFilter] = useState('');
  const [queue, setQueue] = useState<BuybackRequestDto[]>([]);
  const [rules, setRules] = useState<BuybackPriceRuleDto[]>([]);

  const loadQueue = useCallback(
    () => buybackAdminApi.queue(filter || undefined).then((r) => setQueue(r.data)),
    [filter],
  );
  const loadRules = useCallback(() => buybackAdminApi.rules().then((r) => setRules(r.data)), []);

  useEffect(() => {
    if (hydrated && !isAdmin) router.replace('/login?next=/admin/buyback');
  }, [hydrated, isAdmin, router]);
  useEffect(() => {
    if (isAdmin) void loadQueue();
  }, [isAdmin, loadQueue]);
  useEffect(() => {
    if (isAdmin && tab === 'rules') void loadRules();
  }, [isAdmin, tab, loadRules]);

  if (!hydrated || !isAdmin) {
    return <main className="container mx-auto px-4 py-16 text-muted-foreground">Loading…</main>;
  }

  return (
    <main id="main" className="container mx-auto max-w-4xl px-4 py-8">
      <div className="mb-4 flex items-center gap-4">
        <h1 className="text-2xl font-extrabold">Buyback admin</h1>
        <Link href="/admin/reviews" className="text-sm text-accent hover:underline">
          → Review moderation
        </Link>
      </div>
      <div className="mb-6 flex gap-2">
        {(['queue', 'rules'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              'cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium',
              tab === t ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
            )}
          >
            {t === 'queue' ? 'Queue' : 'Price rules'}
          </button>
        ))}
      </div>

      {tab === 'queue' ? (
        <>
          <div className="mb-4 flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Filter</span>
            <select
              className={cn(inputCls, 'cursor-pointer')}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">All</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          {queue.length === 0 ? (
            <p className="py-12 text-center text-muted-foreground">No requests.</p>
          ) : (
            <ul className="space-y-3">
              {queue.map((r) => (
                <QueueRow key={r.id} req={r} onChanged={loadQueue} />
              ))}
            </ul>
          )}
        </>
      ) : (
        <ul className="space-y-2">
          {rules.map((r) => (
            <RuleRow key={r.id} rule={r} onChanged={loadRules} />
          ))}
        </ul>
      )}
    </main>
  );
}
