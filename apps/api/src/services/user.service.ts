import type { AdminUserDto, Role } from '@mobile-planet/types';
import { escapeRegex } from '../utils/localize';
import { ApiError } from '../utils/errors';
import { UserModel, type UserDoc } from '../models/user.model';

type Lean = UserDoc & { _id: unknown };

function toDto(u: Lean): AdminUserDto {
  return {
    id: String(u._id),
    roles: (u.roles ?? ['customer']) as Role[],
    ...(u.name ? { name: u.name } : {}),
    ...(u.mobile ? { mobile: u.mobile } : {}),
    ...(u.email ? { email: u.email } : {}),
  };
}

/**
 * List users for the admin console. By default surfaces staff (non-customer)
 * accounts; pass `q` to search by name/mobile/email across everyone.
 */
export async function listUsers(q?: string): Promise<AdminUserDto[]> {
  const filter: Record<string, unknown> = q
    ? {
        $or: [
          { name: new RegExp(escapeRegex(q), 'i') },
          { mobile: new RegExp(escapeRegex(q), 'i') },
          { email: new RegExp(escapeRegex(q), 'i') },
        ],
      }
    : { roles: { $in: ['catalog', 'ops', 'admin'] } };
  const rows = (await UserModel.find(filter).sort({ createdAt: -1 }).limit(200).lean()) as Lean[];
  return rows.map(toDto);
}

export async function setRoles(id: string, roles: Role[]): Promise<AdminUserDto> {
  const user = await UserModel.findById(id);
  if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
  // Everyone keeps the base customer capability so they can still shop.
  const next = Array.from(new Set<Role>([...roles, 'customer']));
  user.set('roles', next);
  await user.save();
  return toDto(user.toObject() as Lean);
}
