import type { RequestHandler } from 'express';
import type { Role } from '@mobile-planet/types';
import { verifyAccessToken, type AccessTokenPayload } from '../services/token.service';
import { hasRequiredRole } from '../utils/rbac';

/** Require a valid Bearer access token; stashes the payload on res.locals.auth. */
export const requireAuth: RequestHandler = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res
      .status(401)
      .json({ error: { code: 'UNAUTHORIZED', message: 'Missing or malformed Authorization header' } });
    return;
  }
  try {
    res.locals.auth = verifyAccessToken(header.slice('Bearer '.length));
    next();
  } catch {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired access token' } });
  }
};

/** Require the authenticated user to hold at least one of the given roles. */
export const requireRole =
  (...required: Role[]): RequestHandler =>
  (_req, res, next) => {
    const auth = res.locals.auth as AccessTokenPayload | undefined;
    if (!auth) {
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
      return;
    }
    if (!hasRequiredRole(auth.roles, required)) {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Insufficient permissions' } });
      return;
    }
    next();
  };
