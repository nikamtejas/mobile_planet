import { BadgeCheck, Check, ShieldCheck, X } from 'lucide-react';
import type { Refurb, RefurbGrade } from '@mobile-planet/types';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const GRADE_DESC: Record<RefurbGrade, string> = {
  A: 'Like new — minimal to no signs of use',
  B: 'Good — light cosmetic wear',
  C: 'Fair — visible wear, fully functional',
};

export function RefurbReport({ refurb }: { refurb: Refurb }) {
  const checklist = refurb.checklist ?? [];
  const passed = checklist.filter((c) => c.ok).length;
  const months = Math.round(refurb.warrantyDays / 30);

  const groups = new Map<string, typeof checklist>();
  for (const c of checklist) {
    const key = c.category ?? 'Other';
    const arr = groups.get(key) ?? [];
    arr.push(c);
    groups.set(key, arr);
  }

  return (
    <section className="rounded-xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant="accent">Grade {refurb.grade}</Badge>
        <span className="text-sm text-muted-foreground">{GRADE_DESC[refurb.grade]}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <span className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-primary" aria-hidden />
          {months}-month warranty
        </span>
        {checklist.length > 0 && (
          <span className="flex items-center gap-2">
            <BadgeCheck className="h-4 w-4 text-primary" aria-hidden />
            {passed}/{checklist.length}-point inspection passed
          </span>
        )}
      </div>

      {checklist.length > 0 && (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {[...groups].map(([cat, items]) => (
            <div key={cat}>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {cat}
              </p>
              <ul className="space-y-1 text-sm">
                {items.map((c) => (
                  <li key={c.label} className="flex items-center gap-2">
                    {c.ok ? (
                      <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                    ) : (
                      <X className="h-4 w-4 shrink-0 text-destructive" aria-hidden />
                    )}
                    <span className={cn(!c.ok && 'text-muted-foreground line-through')}>{c.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
