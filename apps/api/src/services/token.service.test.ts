import { describe, expect, it } from 'vitest';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from './token.service';

describe('token.service', () => {
  it('round-trips an access token with roles', () => {
    const token = signAccessToken({ sub: 'user-1', roles: ['customer', 'admin'] });
    const payload = verifyAccessToken(token);
    expect(payload.sub).toBe('user-1');
    expect(payload.roles).toEqual(['customer', 'admin']);
  });

  it('round-trips a refresh token with jti + family', () => {
    const token = signRefreshToken({ sub: 'user-1', jti: 'j1', family: 'f1' });
    const payload = verifyRefreshToken(token);
    expect(payload).toMatchObject({ sub: 'user-1', jti: 'j1', family: 'f1' });
  });

  it('rejects a tampered/garbage token', () => {
    expect(() => verifyAccessToken('not.a.jwt')).toThrow();
  });

  it('does not accept an access token as a refresh token (separate secrets)', () => {
    const access = signAccessToken({ sub: 'u', roles: ['customer'] });
    expect(() => verifyRefreshToken(access)).toThrow();
  });

  it('hashToken is deterministic and collision-resistant for distinct inputs', () => {
    expect(hashToken('abc')).toBe(hashToken('abc'));
    expect(hashToken('abc')).not.toBe(hashToken('abd'));
  });
});
