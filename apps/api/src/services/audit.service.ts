import type { AuditLogDto } from '@mobile-planet/types';
import { AuditLogModel, type AuditLogDoc } from '../models/audit-log.model';
import { UserModel } from '../models/user.model';

interface WriteAuditArgs {
  actorId: string;
  action: string;
  target?: string;
  meta?: Record<string, unknown>;
}

/**
 * Append one entry to the audit trail. Best-effort: an audit failure must never
 * break the primary action, so errors are swallowed (and logged).
 */
export async function writeAudit(args: WriteAuditArgs): Promise<void> {
  try {
    const actor = await UserModel.findById(args.actorId).lean();
    const actorLabel = actor?.name || actor?.mobile || actor?.email || String(args.actorId);
    await AuditLogModel.create({
      actorId: args.actorId,
      actorLabel,
      action: args.action,
      ...(args.target ? { target: args.target } : {}),
      ...(args.meta ? { meta: args.meta } : {}),
    });
  } catch (err) {
    console.error('Audit write failed:', err);
  }
}

type Lean = AuditLogDoc & { _id: unknown; createdAt?: Date };

function toDto(a: Lean): AuditLogDto {
  return {
    id: String(a._id),
    actor: a.actorLabel,
    action: a.action,
    at: (a.createdAt ?? new Date()).toISOString(),
    ...(a.target ? { target: a.target } : {}),
    ...(a.meta ? { meta: a.meta as Record<string, unknown> } : {}),
  };
}

export async function listAudit(limit = 100): Promise<AuditLogDto[]> {
  const rows = (await AuditLogModel.find().sort({ createdAt: -1 }).limit(limit).lean()) as Lean[];
  return rows.map(toDto);
}
