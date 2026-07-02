import 'dotenv/config';
import { connectDb, disconnectDb } from '../db/mongoose';
import { normalizeMobile } from '../utils/mobile';
import { UserModel } from '../models/user.model';
import type { Role } from '@mobile-planet/types';

/**
 * DESTRUCTIVE: wipe the users collection and recreate exactly four accounts —
 * one per role. All are mobileVerified so OTP login works immediately.
 * Run: `tsx src/scripts/reset-users.ts`.
 */
const USERS: { mobile: string; name: string; roles: Role[] }[] = [
  // Super-admin: holds every role so it can do anything (catalog, orders, support…).
  { mobile: '+919999900000', name: 'Admin', roles: ['admin', 'catalog', 'ops', 'customer'] },
  { mobile: '+919999900001', name: 'Catalog Manager', roles: ['catalog'] },
  { mobile: '+919999900002', name: 'Ops Manager', roles: ['ops'] },
  { mobile: '+919999900003', name: 'Test Customer', roles: ['customer'] },
];

async function main(): Promise<void> {
  await connectDb();
  try {
    const before = await UserModel.countDocuments({});
    const del = await UserModel.deleteMany({});
    console.log(`Deleted ${del.deletedCount} of ${before} existing users.`);

    for (const u of USERS) {
      const created = await UserModel.create({
        name: u.name,
        mobile: normalizeMobile(u.mobile),
        roles: u.roles,
        mobileVerified: true,
      });
      console.log(`✓ ${created.mobile}  ${created.name}  roles=${JSON.stringify(created.roles)}`);
    }

    console.log(`Total users now: ${await UserModel.countDocuments({})}`);
  } finally {
    await disconnectDb();
  }
}

main().catch((e: unknown) => {
  console.error('reset-users failed:', e instanceof Error ? e.message : e);
  process.exit(1);
});
