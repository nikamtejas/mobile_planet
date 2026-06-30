import { Router } from 'express';
import { mongoose } from '../db/mongoose';

export const healthRouter = Router();

/** Liveness + DB connectivity probe. */
healthRouter.get('/', (_req, res) => {
  const dbStates: Record<number, string> = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
    99: 'uninitialized',
  };
  const state = dbStates[mongoose.connection.readyState] ?? 'unknown';
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    db: state,
    timestamp: new Date().toISOString(),
  });
});
