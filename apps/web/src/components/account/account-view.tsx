'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BadgeCheck,
  GitCompareArrows,
  Headset,
  Heart,
  LogOut,
  Mail,
  MapPin,
  Package,
  Phone,
  RefreshCcw,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { isStaff } from '@mobile-planet/types';
import { useAuth } from '@/providers/auth';
import { useStore } from '@/providers/store';
import { orderApi, buybackApi } from '@/lib/client-api';
import { Badge } from '@/components/ui/badge';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BuybackRequestDto, OrderDto } from '@mobile-planet/types';

function initials(name?: string, mobile?: string): string {
  if (name) {
    const parts = name.trim().split(/\s+/);
    return (parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '');
  }
  return mobile ? mobile.slice(-2) : 'MP';
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 text-center">
      <p className="text-2xl font-extrabold">{value}</p>
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
    </div>
  );
}

function ActionCard({
  href,
  icon,
  title,
  desc,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-start gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary hover:bg-primary/5"
    >
      <span className="mt-0.5 text-primary">{icon}</span>
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted-foreground">{desc}</span>
      </span>
    </Link>
  );
}

export function AccountView() {
  const { user, hydrated, isAuthed, logout } = useAuth();
  const { wishlist, compare, hydrated: storeHydrated } = useStore();
  const router = useRouter();
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [buybacks, setBuybacks] = useState<BuybackRequestDto[]>([]);

  useEffect(() => {
    if (hydrated && !isAuthed) router.replace('/login?next=/account');
  }, [hydrated, isAuthed, router]);

  useEffect(() => {
    if (!isAuthed) return;
    void orderApi.list().then((r) => setOrders(r.data)).catch(() => setOrders([]));
    void buybackApi.list().then((r) => setBuybacks(r.data)).catch(() => setBuybacks([]));
  }, [isAuthed]);

  const totalSpent = useMemo(
    () => orders.filter((o) => o.paymentStatus === 'paid').reduce((s, o) => s + o.totals.total, 0),
    [orders],
  );
  const staff = Boolean(user && isStaff(user.roles));
  const staffRoles = (user?.roles ?? []).filter((r) => r !== 'customer');

  if (!hydrated || !isAuthed || !user) {
    return <main className="container mx-auto px-4 py-16 text-muted-foreground">Loading…</main>;
  }

  return (
    <main id="main" className="container mx-auto max-w-4xl px-4 py-8">
      {/* Profile header */}
      <section className="flex flex-col items-start gap-4 rounded-2xl border border-border bg-gradient-to-br from-primary/10 to-transparent p-6 sm:flex-row sm:items-center">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary text-2xl font-extrabold uppercase text-primary-foreground">
          {initials(user.name, user.mobile)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold">{user.name || 'Mobile Planet Customer'}</h1>
            {staff && (
              <Badge variant="primary" className="gap-1">
                <ShieldCheck className="h-3.5 w-3.5" /> {staffRoles.join(', ')}
              </Badge>
            )}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {user.mobile && (
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3.5 w-3.5" /> {user.mobile}
                {user.mobileVerified && <BadgeCheck className="h-3.5 w-3.5 text-primary" />}
              </span>
            )}
            {user.email && (
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3.5 w-3.5" /> {user.email}
                {user.emailVerified && <BadgeCheck className="h-3.5 w-3.5 text-primary" />}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            logout();
            router.push('/');
          }}
          className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
        >
          <LogOut className="h-4 w-4" /> Log out
        </button>
      </section>

      {/* Staff shortcut */}
      {staff && (
        <Link
          href="/admin"
          className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/5 p-4 transition-colors hover:bg-primary/10"
        >
          <span className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <span>
              <span className="block font-semibold">Admin console</span>
              <span className="block text-sm text-muted-foreground">
                Manage catalog, orders, coupons, content and more
              </span>
            </span>
          </span>
          <span className="text-sm font-medium text-primary">Open →</span>
        </Link>
      )}

      {/* Stats */}
      <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Orders" value={orders.length} />
        <Stat label="Spent" value={formatInr(totalSpent)} />
        <Stat label="Trade-ins" value={buybacks.length} />
        <Stat label="Wishlist" value={storeHydrated ? wishlist.length : 0} />
      </section>

      {/* Quick actions */}
      <h2 className="mb-3 mt-8 text-lg font-bold">Manage</h2>
      <section className="grid gap-3 sm:grid-cols-2">
        <ActionCard href="/account/orders" icon={<Package className="h-5 w-5" />} title="Orders & invoices" desc="Track orders and download GST invoices" />
        <ActionCard href="/account/addresses" icon={<MapPin className="h-5 w-5" />} title="Saved addresses" desc="Add, edit or remove delivery addresses" />
        <ActionCard href="/account/buyback" icon={<RefreshCcw className="h-5 w-5" />} title="Buyback requests" desc="Trade-in quotes and pickup status" />
        <ActionCard href="/account/support" icon={<Headset className="h-5 w-5" />} title="Support" desc="Chat with our support team" />
        <ActionCard href="/wishlist" icon={<Heart className="h-5 w-5" />} title="Wishlist" desc={`${storeHydrated ? wishlist.length : 0} saved phones`} />
        <ActionCard href="/compare" icon={<GitCompareArrows className="h-5 w-5" />} title="Compare" desc={`${storeHydrated ? compare.length : 0} in comparison`} />
      </section>

      {/* Recent orders */}
      <div className="mb-3 mt-8 flex items-center justify-between">
        <h2 className="text-lg font-bold">Recent orders</h2>
        <Link href="/account/orders" className="text-sm font-medium text-accent hover:underline">
          View all
        </Link>
      </div>
      {orders.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center">
          <ShoppingBag className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden />
          <p className="mt-2 text-sm text-muted-foreground">No orders yet.</p>
          <Link href="/search" className="mt-3 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
            Start shopping
          </Link>
        </div>
      ) : (
        <ul className="space-y-2">
          {orders.slice(0, 3).map((o) => (
            <li key={o.id}>
              <Link
                href={`/order/${o.id}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary"
              >
                <div className="min-w-0">
                  <p className="font-mono text-sm font-semibold">{o.orderNo}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(o.createdAt).toLocaleDateString()} · {o.items.length} item
                    {o.items.length > 1 ? 's' : ''}
                  </p>
                </div>
                <span className="text-sm font-semibold">{formatInr(o.totals.total)}</span>
                <Badge variant={o.status === 'delivered' ? 'success' : 'outline'} className={cn('capitalize')}>
                  {o.status}
                </Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
