'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { GitCompareArrows, Heart, ShieldCheck, ShoppingCart, User } from 'lucide-react';
import { useStore } from '@/providers/store';
import { useCart } from '@/providers/cart';
import { useAuth } from '@/providers/auth';
import { ThemeToggle } from '@/components/theme-toggle';

function CountLink({
  href,
  label,
  count,
  children,
}: {
  href: string;
  label: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-label={count > 0 ? `${label} (${count})` : label}
      className="relative inline-flex h-10 w-10 items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground">
          {count}
        </span>
      )}
    </Link>
  );
}

export function HeaderActions() {
  const { wishlist, compare, hydrated } = useStore();
  const { count } = useCart();
  const { isAuthed, user } = useAuth();
  const isAdmin = Boolean(user && (user.roles.includes('admin') || user.roles.includes('staff')));

  return (
    <div className="flex items-center gap-1">
      <CountLink href="/wishlist" label="Wishlist" count={hydrated ? wishlist.length : 0}>
        <Heart className="h-5 w-5" aria-hidden />
      </CountLink>
      <CountLink href="/compare" label="Compare" count={hydrated ? compare.length : 0}>
        <GitCompareArrows className="h-5 w-5" aria-hidden />
      </CountLink>
      <CountLink href="/cart" label="Cart" count={count}>
        <ShoppingCart className="h-5 w-5" aria-hidden />
      </CountLink>
      <Link
        href={isAuthed ? '/account/orders' : '/login'}
        aria-label={isAuthed ? 'Your account' : 'Log in'}
        className="inline-flex h-10 w-10 items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <User className="h-5 w-5" aria-hidden />
      </Link>
      {isAdmin && (
        <Link
          href="/admin/buyback"
          aria-label="Buyback admin"
          className="inline-flex h-10 w-10 items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ShieldCheck className="h-5 w-5" aria-hidden />
        </Link>
      )}
      <ThemeToggle />
    </div>
  );
}
