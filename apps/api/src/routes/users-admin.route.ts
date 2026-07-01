import { Router } from 'express';
import { setRolesSchema } from '@mobile-planet/types';
import type { SetRoles } from '@mobile-planet/types';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import type { AccessTokenPayload } from '../services/token.service';
import { listUsers, setRoles } from '../services/user.service';
import { writeAudit } from '../services/audit.service';

export const usersAdminRouter = Router();
// Managing roles is admin-only.
usersAdminRouter.use(requireAuth, requireRole('admin'));

function actorId(res: { locals: Record<string, unknown> }): string {
  return (res.locals.auth as AccessTokenPayload).sub;
}

usersAdminRouter.get('/', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json({ data: await listUsers(q) });
  } catch (err) {
    next(err);
  }
});

usersAdminRouter.patch('/:id/roles', validateBody(setRolesSchema), async (req, res, next) => {
  try {
    const { roles } = res.locals.validatedBody as SetRoles;
    const id = req.params.id as string;
    const dto = await setRoles(id, roles);
    // Role changes are sensitive — audited.
    await writeAudit({
      actorId: actorId(res),
      action: 'role.change',
      target: dto.name || dto.mobile || dto.id,
      meta: { roles: dto.roles },
    });
    res.json({ data: dto });
  } catch (err) {
    next(err);
  }
});
