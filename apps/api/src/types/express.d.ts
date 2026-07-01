import 'express';

declare global {
  namespace Express {
    interface Request {
      // Raw request body captured by express.json({ verify }) for webhook HMAC.
      rawBody?: Buffer;
    }
  }
}

export {};
