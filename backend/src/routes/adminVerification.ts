import { Router, Request, Response } from 'express';
import { requireRoles } from '../middleware/authGuard';
import { AuditEntry, VerificationStatus } from '../types';

const router = Router();

async function writeAuditLog(
  db: { query: (sql: string, params: unknown[]) => Promise<unknown> },
  entry: AuditEntry
) {
  await db.query(
    `INSERT INTO audit_logs
      (actor_user_id, actor_role, action, entity_type, entity_id, old_value, new_value, reason, ip_address)
     VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9)`,
    [
      entry.actorUserId,
      entry.actorRole,
      entry.action,
      entry.entityType,
      entry.entityId,
      entry.oldValue ? JSON.stringify(entry.oldValue) : null,
      entry.newValue ? JSON.stringify(entry.newValue) : null,
      entry.reason ?? null,
      entry.ipAddress ?? null,
    ]
  );
}

router.post(
  '/verifications/:id/decision',
  requireRoles('admin', 'super_admin'),
  async (req: Request, res: Response) => {
    const requestId = req.params.id;
    const { nextStatus, reason } = req.body as {
      nextStatus: VerificationStatus;
      reason?: string;
    };

    if (
      (nextStatus === 'action_required' ||
        nextStatus === 'rejected' ||
        nextStatus === 'suspended') &&
      !reason?.trim()
    ) {
      return res.status(400).json({ error: 'Reason is required for this decision' });
    }

    const db = (
      req as Request & {
        db: { query: (sql: string, params: unknown[]) => Promise<unknown> };
      }
    ).db;
    const actor = req.user!;
    const oldStatus: VerificationStatus = 'pending';

    await writeAuditLog(db, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: 'status_changed',
      entityType: 'verification_request',
      entityId: requestId,
      oldValue: { status: oldStatus },
      newValue: { status: nextStatus },
      reason,
      ipAddress: req.ip,
    });

    return res.json({ requestId, status: nextStatus, audited: true });
  }
);

export default router;
