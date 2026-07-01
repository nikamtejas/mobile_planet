'use client';

import { useState } from 'react';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';

const ANNUAL_RATE = 0.15; // 15% p.a. (illustrative)
const TENURES = [3, 6, 9, 12];

/** Standard reducing-balance EMI. Amounts in paise. */
function emi(principalPaise: number, months: number): number {
  const r = ANNUAL_RATE / 12;
  const factor = Math.pow(1 + r, months);
  return Math.round((principalPaise * r * factor) / (factor - 1));
}

export function EmiCalculator({ price }: { price: number }) {
  const [months, setMonths] = useState(6);
  const monthly = emi(price, months);
  const total = monthly * months;

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h3 className="font-semibold">EMI options</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        No-cost EMI available at checkout · {Math.round(ANNUAL_RATE * 100)}% p.a. illustrative
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {TENURES.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMonths(m)}
            className={cn(
              'cursor-pointer rounded-md border px-3 py-1.5 text-sm transition-colors',
              m === months ? 'border-primary bg-primary/10 font-semibold' : 'border-border hover:bg-muted',
            )}
          >
            {m} months
          </button>
        ))}
      </div>
      <div className="mt-4 flex items-baseline gap-2">
        <span className="text-2xl font-bold tabular-nums">{formatInr(monthly)}</span>
        <span className="text-sm text-muted-foreground">/ month</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
        Total payable over {months} months: {formatInr(total)}
      </p>
    </div>
  );
}
