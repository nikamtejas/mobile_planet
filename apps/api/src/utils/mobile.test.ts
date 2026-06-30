import { describe, expect, it } from 'vitest';
import { isValidIndianMobile, normalizeMobile } from './mobile';

describe('normalizeMobile', () => {
  it('normalizes the various accepted formats to +91XXXXXXXXXX', () => {
    expect(normalizeMobile('9876543210')).toBe('+919876543210');
    expect(normalizeMobile('+919876543210')).toBe('+919876543210');
    expect(normalizeMobile('919876543210')).toBe('+919876543210');
    expect(normalizeMobile('98765 43210')).toBe('+919876543210');
  });
});

describe('isValidIndianMobile', () => {
  it('accepts valid Indian numbers', () => {
    expect(isValidIndianMobile('9876543210')).toBe(true);
    expect(isValidIndianMobile('+919876543210')).toBe(true);
  });
  it('rejects invalid numbers', () => {
    expect(isValidIndianMobile('123')).toBe(false);
    expect(isValidIndianMobile('1234567890')).toBe(false); // must start 6-9
    expect(isValidIndianMobile('98765432101')).toBe(false); // too long
  });
});
