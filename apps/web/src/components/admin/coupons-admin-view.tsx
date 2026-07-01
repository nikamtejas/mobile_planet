'use client';

import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { couponsAdminApi } from '@/lib/client-api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CouponDto, CouponInput, CouponType } from '@mobile-planet/types';

const inputCls =
  'h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';

function describeValue(c: CouponDto): string {
  return c.type === 'percent'
    ? `${c.value}% off${c.maxDiscount ? ` (max ${formatInr(c.maxDiscount)})` : ''}`
    : `${formatInr(c.value)} off`;
}

function CreateCoupon({ onChanged }: { onChanged: () => void }) {
  const [f, setF] = useState({ code: '', type: 'percent' as CouponType, value: '', minCart: '', maxDiscount: '', expiresAt: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      const body: CouponInput = {
        code: f.code.trim().toUpperCase(),
        type: f.type,
        value: f.type === 'percent' ? Number(f.value) : Number(f.value) * 100,
        minCartAmount: f.minCart ? Number(f.minCart) * 100 : 0,
        active: true,
        ...(f.type === 'percent' && f.maxDiscount ? { maxDiscount: Number(f.maxDiscount) * 100 } : {}),
        ...(f.expiresAt ? { expiresAt: new Date(f.expiresAt).toISOString() } : {}),
      };
      await couponsAdminApi.create(body);
      setF({ code: '', type: 'percent', value: '', minCart: '', maxDiscount: '', expiresAt: '' });
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-border bg-card p-4">
      <p className="text-sm font-semibold">New coupon</p>
      <div className="flex flex-wrap items-center gap-2">
        <input className={cn(inputCls, 'w-32 uppercase')} placeholder="CODE" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
        <select className={cn(inputCls, 'cursor-pointer')} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as CouponType })}>
          <option value="percent">percent</option>
          <option value="flat">flat ₹</option>
        </select>
        <input className={cn(inputCls, 'w-24')} inputMode="numeric" placeholder={f.type === 'percent' ? '% value' : '₹ value'} value={f.value} onChange={(e) => setF({ ...f, value: e.target.value.replace(/\D/g, '') })} />
        <input className={cn(inputCls, 'w-28')} inputMode="numeric" placeholder="Min cart ₹" value={f.minCart} onChange={(e) => setF({ ...f, minCart: e.target.value.replace(/\D/g, '') })} />
        {f.type === 'percent' && (
          <input className={cn(inputCls, 'w-28')} inputMode="numeric" placeholder="Max disc ₹" value={f.maxDiscount} onChange={(e) => setF({ ...f, maxDiscount: e.target.value.replace(/\D/g, '') })} />
        )}
        <input type="date" className={cn(inputCls, 'w-36')} value={f.expiresAt} onChange={(e) => setF({ ...f, expiresAt: e.target.value })} />
        <Button type="button" size="sm" onClick={create} disabled={busy || !f.code || !f.value}>Create</Button>
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
    </div>
  );
}

function CouponRow({ c, onChanged }: { c: CouponDto; onChanged: () => void }) {
  const toggle = async () => {
    await couponsAdminApi.update(c.id, { active: !c.active });
    onChanged();
  };
  const remove = async () => {
    if (!confirm(`Delete coupon ${c.code}?`)) return;
    await couponsAdminApi.remove(c.id);
    onChanged();
  };
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3 text-sm">
      <span className="min-w-24 font-mono font-bold">{c.code}</span>
      <span className="flex-1 text-muted-foreground">{describeValue(c)}</span>
      {c.minCartAmount > 0 && <span className="text-xs text-muted-foreground">min {formatInr(c.minCartAmount)}</span>}
      {c.expiresAt && <span className="text-xs text-muted-foreground">exp {new Date(c.expiresAt).toLocaleDateString()}</span>}
      <span className="text-xs text-muted-foreground">used {c.usedCount}</span>
      <Badge variant={c.active ? 'success' : 'outline'}>{c.active ? 'active' : 'off'}</Badge>
      <Button type="button" size="sm" variant="outline" onClick={toggle}>{c.active ? 'Disable' : 'Enable'}</Button>
      <button type="button" onClick={remove} aria-label="Delete" className="text-muted-foreground hover:text-destructive">
        <Trash2 className="h-4 w-4" />
      </button>
    </li>
  );
}

export function CouponsAdminView() {
  const [coupons, setCoupons] = useState<CouponDto[]>([]);
  const load = useCallback(() => couponsAdminApi.list().then((r) => setCoupons(r.data)), []);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">Coupons</h1>
      <CreateCoupon onChanged={load} />
      {coupons.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">No coupons yet.</p>
      ) : (
        <ul className="space-y-2">
          {coupons.map((c) => (
            <CouponRow key={c.id} c={c} onChanged={load} />
          ))}
        </ul>
      )}
    </div>
  );
}
