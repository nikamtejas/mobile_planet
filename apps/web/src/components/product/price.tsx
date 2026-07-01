import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';

export function Price({
  price,
  mrp,
  discountPct,
  size = 'md',
}: {
  price: number;
  mrp: number;
  discountPct: number;
  size?: 'sm' | 'md' | 'lg';
}) {
  const showMrp = mrp > price;
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span
        className={cn(
          'font-bold tabular-nums',
          size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-lg',
        )}
      >
        {formatInr(price)}
      </span>
      {showMrp && (
        <span className="text-sm text-muted-foreground line-through tabular-nums">
          {formatInr(mrp)}
        </span>
      )}
      {discountPct > 0 && <span className="text-sm font-semibold text-primary">{discountPct}% off</span>}
    </div>
  );
}
