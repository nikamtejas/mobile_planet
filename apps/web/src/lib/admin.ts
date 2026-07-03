import type { Role } from '@mobile-planet/types';

/** Capability checks that mirror the API's RBAC (see requireRole on each admin route). */
export const canCatalog = (roles: Role[]): boolean =>
  roles.includes('admin') || roles.includes('catalog');
export const canOps = (roles: Role[]): boolean =>
  roles.includes('admin') || roles.includes('ops');
export const canAdmin = (roles: Role[]): boolean => roles.includes('admin');
export const canDashboard = (roles: Role[]): boolean =>
  canCatalog(roles) || canOps(roles) || canAdmin(roles);

export type Capability = 'dashboard' | 'catalog' | 'ops' | 'admin';

export interface AdminNavItem {
  href: string;
  label: string;
  cap: Capability;
}

/** Sidebar entries; each is shown only if the signed-in user has the capability. */
export const ADMIN_NAV: AdminNavItem[] = [
  { href: '/admin', label: 'Dashboard', cap: 'dashboard' },
  { href: '/admin/catalog', label: 'Catalog', cap: 'catalog' },
  { href: '/admin/orders', label: 'Orders', cap: 'ops' },
  { href: '/admin/refunds', label: 'Refunds', cap: 'ops' },
  { href: '/admin/buyback', label: 'Buyback', cap: 'ops' },
  { href: '/admin/support', label: 'Support', cap: 'ops' },
  { href: '/admin/reviews', label: 'Reviews', cap: 'catalog' },
  { href: '/admin/coupons', label: 'Coupons', cap: 'catalog' },
  { href: '/admin/cms', label: 'CMS', cap: 'catalog' },
  { href: '/admin/stores', label: 'Stores', cap: 'catalog' },
  { href: '/admin/users', label: 'Users & roles', cap: 'admin' },
  { href: '/admin/audit', label: 'Audit log', cap: 'admin' },
];

export function hasCapability(roles: Role[], cap: Capability): boolean {
  switch (cap) {
    case 'dashboard':
      return canDashboard(roles);
    case 'catalog':
      return canCatalog(roles);
    case 'ops':
      return canOps(roles);
    case 'admin':
      return canAdmin(roles);
  }
}
