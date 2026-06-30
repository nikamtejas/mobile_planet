import { describe, expect, it } from 'vitest';
import { hasRequiredRole } from './rbac';

describe('hasRequiredRole', () => {
  it('allows when no role is required', () => {
    expect(hasRequiredRole(['customer'], [])).toBe(true);
  });
  it('allows when the user has one of the required roles', () => {
    expect(hasRequiredRole(['customer', 'admin'], ['admin'])).toBe(true);
    expect(hasRequiredRole(['staff'], ['admin', 'staff'])).toBe(true);
  });
  it('denies when the user lacks all required roles', () => {
    expect(hasRequiredRole(['customer'], ['admin'])).toBe(false);
    expect(hasRequiredRole([], ['admin'])).toBe(false);
  });
});
