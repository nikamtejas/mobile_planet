import 'dotenv/config';
import { connectDb, disconnectDb } from '../db/mongoose';
import { UserModel } from '../models/user.model';
import { ProductModel } from '../models/product.model';

/** Read-only sanity check: confirm the configured MONGODB_URI connects and
 * report whether the DB has been seeded. Run: `tsx src/scripts/db-check.ts`. */
async function main(): Promise<void> {
  const t0 = Date.now();
  await connectDb();
  const [users, products, admins] = await Promise.all([
    UserModel.estimatedDocumentCount(),
    ProductModel.estimatedDocumentCount(),
    UserModel.countDocuments({ roles: 'admin' }),
  ]);
  console.log(
    `✓ connected in ${Date.now() - t0}ms | users=${users} products=${products} admins=${admins}`,
  );
  await disconnectDb();
}

main().catch((e: unknown) => {
  console.error('✗ DB CHECK FAILED:', e instanceof Error ? e.message : e);
  process.exit(1);
});
