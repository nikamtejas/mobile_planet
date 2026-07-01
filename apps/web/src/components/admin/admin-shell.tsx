'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { isStaff } from '@mobile-planet/types';
import { useAuth } from '@/providers/auth';
import { ADMIN_NAV, hasCapability } from '@/lib/admin';
import { cn } from '@/lib/utils';

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, hydrated } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const roles = user?.roles ?? [];
  const staff = Boolean(user && isStaff(roles));

  // Only bounce to login when there's NO session. A logged-in non-staff user
  // must NOT be redirected — that would ping-pong with the login page's
  // "already authed → go to next" redirect and loop forever.
  useEffect(() => {
    if (hydrated && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [hydrated, user, router, pathname]);

  if (!hydrated || !user) {
    return <main className="container mx-auto px-4 py-16 text-muted-foreground">Loading…</main>;
  }

  // Logged in, but this account has no staff role.
  if (!staff) {
    return (
      <main className="container mx-auto px-4 py-20">
        <div className="mx-auto max-w-md rounded-xl border border-border bg-card p-8 text-center">
          <h1 className="text-xl font-bold">Staff access only</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            You’re signed in as a customer. The admin console needs a catalog, ops, or admin role.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Link
              href="/"
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              Back to store
            </Link>
            <Link href="/account" className="rounded-md border border-border px-4 py-2 text-sm font-medium">
              Your account
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const nav = ADMIN_NAV.filter((item) => hasCapability(roles, item.cap));

  return (
    <div className="container mx-auto flex flex-col gap-6 px-4 py-6 md:flex-row">
      <aside className="md:w-56 md:shrink-0">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">Admin</h2>
          <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium">
            {roles.filter((r) => r !== 'customer').join(', ') || 'staff'}
          </span>
        </div>
        <nav className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
          {nav.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'shrink-0 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  active ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
