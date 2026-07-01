'use client';

import { useAuth } from '@/providers/auth';
import { hasCapability, type Capability } from '@/lib/admin';

/**
 * Client-side capability gate for an admin page's content. Mirrors the API RBAC:
 * a signed-in staffer without the capability sees a clear "no access" panel
 * rather than a stream of 403 errors (the API still enforces the boundary).
 */
export function RequireCap({ cap, children }: { cap: Capability; children: React.ReactNode }) {
  const { user, hydrated } = useAuth();
  const roles = user?.roles ?? [];

  if (!hydrated) {
    return <p className="py-16 text-center text-muted-foreground">Loading…</p>;
  }
  if (!hasCapability(roles, cap)) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center">
        <h1 className="text-lg font-bold">You don’t have access to this section</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your role ({roles.filter((r) => r !== 'customer').join(', ') || 'customer'}) can’t use this
          area. Ask an admin if you need the <span className="font-medium">{cap}</span> capability.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}
