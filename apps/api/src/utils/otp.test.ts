import { describe, expect, it } from 'vitest';
import { generateOtp } from './otp';

describe('generateOtp', () => {
  it('produces a numeric code of the requested length', () => {
    for (const len of [4, 6, 8]) {
      const code = generateOtp(len);
      expect(code).toHaveLength(len);
      expect(code).toMatch(/^\d+$/);
    }
  });
});
