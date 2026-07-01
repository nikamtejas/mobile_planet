import 'dotenv/config';
import { connectDb, disconnectDb } from '../db/mongoose';
import { normalizeMobile } from '../utils/mobile';
import { UserModel } from '../models/user.model';
import { ROLES, type Role } from '@mobile-planet/types';

/**
 * Local dev helper: grant staff role(s) to an EXISTING account so you can open
 * the /admin console with your own login. Register/log in once first, then:
 *
 *   pnpm --filter @mobile-planet/api make-admin you@example.com
 *   pnpm --filter @mobile-planet/api make-admin 9812345678 catalog ops
 *
 * Defaults to the `admin` role. The `customer` role is always kept. This is a
 * one-off CLI on purpose — never expose it as an HTTP route.
 */
async function main(): Promise<void> {
  const [identifier, ...roleArgs] = process.argv.slice(2);
  if (!identifier) {
    console.error('Usage: make-admin <email|mobile> [roles...]   (default role: admin)');
    process.exit(1);
  }

  const requested = (roleArgs.length ? roleArgs : ['admin']) as Role[];
  const invalid = requested.filter((r) => !ROLES.includes(r));
  if (invalid.length) {
    console.error(`Invalid role(s): ${invalid.join(', ')}. Valid roles: ${ROLES.join(', ')}`);
    process.exit(1);
  }

  await connectDb();
  try {
    const looksMobile = /^(\+?91)?[6-9]\d{9}$/.test(identifier.trim());
    const query = looksMobile
      ? { mobile: normalizeMobile(identifier) }
      : { email: identifier.toLowerCase().trim() };

    const user = await UserModel.findOne(query);
    if (!user) {
      console.error(`No account found for "${identifier}". Register or log in once first.`);
      process.exit(1);
    }

    // Merge in the requested roles, always keeping `customer`.
    const next = Array.from(new Set<Role>([...(user.roles as Role[]), ...requested, 'customer']));
    user.roles = next;
    await user.save();

    console.log(`✓ ${user.email ?? user.mobile} now has roles: ${next.join(', ')}`);
  } finally {
    await disconnectDb();
  }
}

main().catch((err) => {
  console.error('make-admin failed:', err);
  process.exit(1);
});
