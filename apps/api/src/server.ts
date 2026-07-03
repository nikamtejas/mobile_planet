import 'dotenv/config';
import { createApp } from './app';
import { connectDb, disconnectDb } from './db/mongoose';
import { env } from './config/env';
import { initSentry } from './services/sentry';

async function main(): Promise<void> {
  initSentry();
  await connectDb();
  const app = createApp();

  const server = app.listen(env.PORT, () => {
    console.log(`🚀 API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = async (signal: string) => {
    console.log(`\n${signal} received — shutting down gracefully...`);
    server.close(() => void 0);
    await disconnectDb();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
