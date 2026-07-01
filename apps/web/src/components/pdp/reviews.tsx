import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Reviews({ ratingAvg, ratingCount }: { ratingAvg: number; ratingCount: number }) {
  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <h2 className="text-lg font-bold">Ratings &amp; reviews</h2>
      <div className="mt-3 flex items-center gap-3">
        <div className="flex" aria-hidden>
          {[0, 1, 2, 3, 4].map((i) => (
            <Star
              key={i}
              className={cn(
                'h-5 w-5',
                i < Math.round(ratingAvg) ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground/40',
              )}
            />
          ))}
        </div>
        <span className="text-sm text-muted-foreground">
          {ratingCount > 0
            ? `${ratingAvg.toFixed(1)} out of 5 · ${ratingCount} ratings`
            : 'No ratings yet'}
        </span>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">
        Written, verified-purchase reviews are coming soon.
      </p>
    </div>
  );
}
