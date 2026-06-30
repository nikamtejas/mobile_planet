import type { PaginationMeta } from '@mobile-planet/types';

/** Build a `PaginationMeta` envelope from page/limit/total. */
export function buildPaginationMeta(args: {
  page: number;
  limit: number;
  total: number;
}): PaginationMeta {
  const { page, limit, total } = args;
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  return {
    page,
    limit,
    total,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
}

/** Mongo skip offset for a 1-based page. */
export function pageSkip(page: number, limit: number): number {
  return (page - 1) * limit;
}
