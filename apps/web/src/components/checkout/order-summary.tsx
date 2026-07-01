import type { OrderTotals } from '@mobile-planet/types';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';

function Row({
  label,
  value,
  muted,
  accent,
}: {
  label: string;
  value: string;
  muted?: boolean;
  accent?: boolean;
}) {
  return (
    <div className={cn('flex justify-between py-0.5', muted && 'text-muted-foreground', accent && 'text-primary')}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

export function OrderSummary({ totals }: { totals: OrderTotals }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 text-sm">
      <h2 className="mb-3 font-semibold">Order summary</h2>
      <Row label="Subtotal" value={formatInr(totals.subtotal)} />
      {totals.discount > 0 && (
        <Row
          label={`Discount${totals.couponCode ? ` (${totals.couponCode})` : ''}`}
          value={`- ${formatInr(totals.discount)}`}
          accent
        />
      )}
      <Row label="Shipping" value={totals.shipping === 0 ? 'FREE' : formatInr(totals.shipping)} />
      {totals.buybackAdjustment > 0 && (
        <Row label="Trade-in credit" value={`- ${formatInr(totals.buybackAdjustment)}`} accent />
      )}
      <div className="my-2 border-t border-border" />
      <Row label="Taxable value" value={formatInr(totals.taxableValue)} muted />
      {totals.igst > 0 ? (
        <Row label={`IGST (${totals.gstRate}%)`} value={formatInr(totals.igst)} muted />
      ) : (
        <>
          <Row label={`CGST (${totals.gstRate / 2}%)`} value={formatInr(totals.cgst)} muted />
          <Row label={`SGST (${totals.gstRate / 2}%)`} value={formatInr(totals.sgst)} muted />
        </>
      )}
      <div className="my-2 border-t border-border" />
      <div className="flex justify-between text-base font-bold">
        <span>Total</span>
        <span className="tabular-nums">{formatInr(totals.total)}</span>
      </div>
    </div>
  );
}
