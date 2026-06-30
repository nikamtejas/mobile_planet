import { describe, expect, it } from 'vitest';
import { buildPaginationMeta, pageSkip } from './pagination';

describe('buildPaginationMeta', () => {
  it('computes total pages and flags for a middle page', () => {
    const meta = buildPaginationMeta({ page: 2, limit: 20, total: 95 });
    expect(meta).toEqual({
      page: 2,
      limit: 20,
      total: 95,
      totalPages: 5,
      hasNext: true,
      hasPrev: true,
    });
  });

  it('handles an empty result set', () => {
    const meta = buildPaginationMeta({ page: 1, limit: 20, total: 0 });
    expect(meta.totalPages).toBe(0);
    expect(meta.hasNext).toBe(false);
    expect(meta.hasPrev).toBe(false);
  });

  it('flags the last page correctly', () => {
    const meta = buildPaginationMeta({ page: 5, limit: 20, total: 95 });
    expect(meta.hasNext).toBe(false);
    expect(meta.hasPrev).toBe(true);
  });
});

describe('pageSkip', () => {
  it('is 0 for the first page', () => {
    expect(pageSkip(1, 20)).toBe(0);
  });
  it('offsets by full pages', () => {
    expect(pageSkip(3, 20)).toBe(40);
  });
});
