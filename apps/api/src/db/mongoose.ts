import mongoose from 'mongoose';
import { env } from '../config/env';

/** Connect to MongoDB and build the indexes declared on registered models. */
export async function connectDb(): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.MONGODB_URI);
  // Ensure every index declared in schemas exists (no implicit, ad-hoc scans).
  await mongoose.syncIndexes();
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}

export { mongoose };
