'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Star } from 'lucide-react';
import { useAuth } from '@/providers/auth';
import { reviewApi } from '@/lib/client-api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ReviewDto } from '@mobile-planet/types';

function Stars({ value }: { value: number }) {
  return (
    <div className="flex" aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <Star
          key={i}
          className={cn('h-4 w-4', i < value ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground/40')}
        />
      ))}
    </div>
  );
}

const inputCls =
  'w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function ReviewsSection({
  slug,
  initialReviews,
  ratingAvg,
  ratingCount,
}: {
  slug: string;
  initialReviews: ReviewDto[];
  ratingAvg: number;
  ratingCount: number;
}) {
  const { isAuthed, hydrated } = useAuth();
  const [reviews, setReviews] = useState<ReviewDto[]>(initialReviews);
  const [liveLoaded, setLiveLoaded] = useState(false);
  const [canReview, setCanReview] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The server-rendered list rides the ISR cache and can be minutes stale —
  // a review the admin just approved wouldn't show. Fetch the live list once
  // on mount so the section always reflects the current moderation state.
  useEffect(() => {
    void reviewApi
      .list(slug)
      .then((r) => {
        setReviews(r.data);
        setLiveLoaded(true);
      })
      .catch(() => undefined);
  }, [slug]);

  useEffect(() => {
    if (hydrated && isAuthed) {
      void reviewApi
        .eligibility(slug)
        .then((r) => {
          setCanReview(r.data.canReview);
          setReason(r.data.reason ?? null);
        })
        .catch(() => undefined);
    }
  }, [hydrated, isAuthed, slug]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await reviewApi.create(slug, { rating, body, ...(title ? { title } : {}) });
      setSubmitted(true);
      setCanReview(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit review');
    } finally {
      setBusy(false);
    }
  };

  // Prefer the live list for the header too — the product's denormalized
  // ratingAvg/ratingCount ride the same stale cache as the page.
  const avg =
    liveLoaded && reviews.length > 0
      ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length
      : liveLoaded
        ? 0
        : ratingAvg;
  const count = liveLoaded ? reviews.length : ratingCount;

  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <h2 className="text-lg font-bold">Ratings &amp; reviews</h2>
      <div className="mt-2 flex items-center gap-3">
        <Stars value={Math.round(avg)} />
        <span className="text-sm text-muted-foreground">
          {count > 0 ? `${avg.toFixed(1)} out of 5 · ${count} ratings` : 'No ratings yet'}
        </span>
      </div>

      {hydrated && !isAuthed && (
        <p className="mt-4 text-sm text-muted-foreground">
          {/* Underlined: color alone can't distinguish a link inside body text (WCAG 1.4.1). */}
          <Link href={`/login?next=/products/${slug}`} className="text-accent underline">
            Log in
          </Link>{' '}
          to review (verified buyers only).
        </p>
      )}
      {isAuthed && submitted && (
        <p className="mt-4 rounded-md bg-muted px-3 py-2 text-sm">
          Thanks! Your review is pending moderation.
        </p>
      )}
      {isAuthed && !submitted && canReview && (
        <form onSubmit={submit} className="mt-4 space-y-3 border-t border-border pt-4">
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} stars`}>
                <Star
                  className={cn(
                    'h-6 w-6 cursor-pointer',
                    n <= rating ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground/40',
                  )}
                />
              </button>
            ))}
          </div>
          <input
            className={inputCls}
            placeholder="Title (optional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <textarea
            className={cn(inputCls, 'min-h-24')}
            placeholder="Share your experience"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
          />
          <Button type="submit" disabled={busy || body.trim().length < 3}>
            {busy ? 'Submitting…' : 'Submit review'}
          </Button>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </form>
      )}
      {isAuthed && !submitted && !canReview && reason && (
        <p className="mt-4 text-sm text-muted-foreground">{reason}</p>
      )}

      <ul className="mt-6 space-y-4">
        {reviews.length === 0 && <li className="text-sm text-muted-foreground">No reviews yet.</li>}
        {reviews.map((r) => (
          <li key={r.id} className="border-t border-border pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <Stars value={r.rating} />
              <span className="text-sm font-semibold">{r.author}</span>
              <time dateTime={r.createdAt} className="text-xs text-muted-foreground">
                {new Date(r.createdAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </time>
            </div>
            {r.title && <p className="mt-1 font-medium">{r.title}</p>}
            <p className="mt-1 text-sm text-muted-foreground">{r.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
