import 'dotenv/config';
import { connectDb, disconnectDb } from '../db/mongoose';
import { normalizeMobile } from '../utils/mobile';
import { UserModel } from '../models/user.model';
import type { Role } from '@mobile-planet/types';

/** Upsert a fresh set of staff accounts (mobileVerified so OTP login works
 * immediately). Run: `tsx src/scripts/create-staff.ts`. */
const STAFF: { mobile: string; name: string; roles: Role[] }[] = [
  { mobile: '+919888800001', name: 'Admin Two', roles: ['admin', 'customer'] },
  { mobile: '+919888800002', name: 'Catalog Two', roles: ['catalog', 'customer'] },
  { mobile: '+919888800003', name: 'Ops Two', roles: ['ops', 'customer'] },
];

async function main(): Promise<void> {
  await connectDb();
  try {
    for (const s of STAFF) {
      const mobile = normalizeMobile(s.mobile);
      const u = await UserModel.findOneAndUpdate(
        { mobile },
        { $set: { name: s.name, roles: s.roles, mobileVerified: true } },
        { upsert: true, new: true },
      );
      console.log(`✓ ${u?.mobile}  roles=${JSON.stringify(u?.roles)}`);
    }
    console.log('--- all staff currently in the DB ---');
    const all = await UserModel.find(
      { roles: { $in: ['admin', 'catalog', 'ops'] } },
      'mobile email roles',
    ).lean();
    for (const u of all) console.log(`  ${u.mobile ?? u.email}  roles=${JSON.stringify(u.roles)}`);
  } finally {
    await disconnectDb();
  }
}

main().catch((e: unknown) => {
  console.error('create-staff failed:', e instanceof Error ? e.message : e);
  process.exit(1);
});
