import { describe, expect, it } from 'vitest';
import { productImportRowSchema } from '@mobile-planet/types';

const base = {
  slug: 'test-phone',
  title: 'Test Phone',
  description: 'A test phone',
  brandSlug: 'samsung',
  condition: 'new',
  color: 'Black',
  ramGb: '8',
  storageGb: '128',
  mrp: '2000000',
  price: '1500000',
  stock: '10',
  sku: 'TEST-8-128',
};

describe('productImportRowSchema', () => {
  it('coerces numeric strings and accepts a valid row', () => {
    const r = productImportRowSchema.safeParse(base);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.ramGb).toBe(8);
      expect(r.data.price).toBe(1500000);
    }
  });

  it('rejects price greater than mrp', () => {
    const r = productImportRowSchema.safeParse({ ...base, price: '2500000' });
    expect(r.success).toBe(false);
  });

  it('requires refurb fields when condition is refurbished', () => {
    const r = productImportRowSchema.safeParse({ ...base, condition: 'refurbished' });
    expect(r.success).toBe(false);
    const ok = productImportRowSchema.safeParse({
      ...base,
      condition: 'refurbished',
      refurbGrade: 'A',
      warrantyDays: '365',
    });
    expect(ok.success).toBe(true);
  });
});
