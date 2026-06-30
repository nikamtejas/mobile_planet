import jwt from 'jsonwebtoken';
import { createHash, randomBytes } from 'node:crypto';
import { env } from '../config/env';
import type { Role } from '@mobile-planet/types';

export interface AccessTokenPayload {
  sub: string;
  roles: Role[];
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  family: string;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: env.JWT_ACCESS_TTL });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET) as unknown as AccessTokenPayload;
}

export function signRefreshToken(payload: RefreshTokenPayload): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn: env.JWT_REFRESH_TTL });
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as unknown as RefreshTokenPayload;
}

/** Random opaque id (used for jti / token family). */
export function newId(): string {
  return randomBytes(16).toString('hex');
}

/** Deterministic sha256 — refresh tokens are stored hashed, never in plaintext. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
