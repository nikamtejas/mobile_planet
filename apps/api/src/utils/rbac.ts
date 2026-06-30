import type { Role } from '@mobile-planet/types';

/** True if the user has at least one of the required roles (empty required = allow). */
export function hasRequiredRole(userRoles: readonly Role[], required: readonly Role[]): boolean {
  if (required.length === 0) return true;
  return userRoles.some((role) => required.includes(role));
}
