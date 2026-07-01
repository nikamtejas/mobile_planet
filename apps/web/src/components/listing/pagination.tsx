import Link from 'next/link';
import { cn } from '@/lib/utils';

const linkCls =
  'inline-flex h-9 items-center rounded-md border border-input px-4 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function Pagination({
  page,
  totalPages,
  hrefFor,
}: {
  page: number;
  totalPages: number;
  hrefFor: (p: number) => string;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav className="flex items-center justify-center gap-3 pt-10" aria-label="Pagination">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} className={linkCls}>
          Previous
        </Link>
      ) : (
        <span className={cn(linkCls, 'pointer-events-none opacity-40')}>Previous</span>
      )}
      <span className="text-sm text-muted-foreground">
        Page {page} of {totalPages}
      </span>
      {page < totalPages ? (
        <Link href={hrefFor(page + 1)} className={linkCls}>
          Next
        </Link>
      ) : (
        <span className={cn(linkCls, 'pointer-events-none opacity-40')}>Next</span>
      )}
    </nav>
  );
}
