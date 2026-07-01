import crypto from 'node:crypto';
import type { RequestHandler } from 'express';
import { verifyAccessToken } from '../services/token.service';

/**
 * Resolves the cart owner:
 *  - a valid Bearer token → `user:<id>` (and sets res.locals.auth/userId)
 *  - otherwise a guest id from the `X-Cart-Id` header → `guest:<id>`
 * A fresh guest id is minted when absent and echoed back in `X-Cart-Id`.
 */
export const resolveCartOwner: RequestHandler = (req, res, next) => {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try {
      const payload = verifyAccessToken(header.slice('Bearer '.length));
      res.locals.auth = payload;
      res.locals.userId = payload.sub;
      res.locals.cartOwner = `user:${payload.sub}`;
      next();
      return;
    } catch {
      // fall through to guest identity
    }
  }
  let guestId = req.header('x-cart-id');
  if (!guestId || !/^[a-f0-9]{16,}$/i.test(guestId)) {
    guestId = crypto.randomBytes(12).toString('hex');
  }
  res.setHeader('X-Cart-Id', guestId);
  res.locals.cartOwner = `guest:${guestId}`;
  next();
};
