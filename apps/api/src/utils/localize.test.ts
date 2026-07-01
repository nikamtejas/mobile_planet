import { describe, expect, it } from 'vitest';
import { escapeRegex } from './localize';

describe('escapeRegex', () => {
  it('escapes regex metacharacters', () => {
    expect(escapeRegex('a+b.c')).toBe('a\\+b\\.c');
  });
  it('leaves plain text unchanged', () => {
    expect(escapeRegex('iPhone 15')).toBe('iPhone 15');
  });
});
