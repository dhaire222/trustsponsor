import { Router, type Response } from 'express';
import { pool } from '../db';
import { adminOnly } from '../middleware/adminOnly';
import { requireRoles } from '../middleware/authGuard';
import type {
  AuditEntry,
  AuthenticatedRequest,
  VerificationStatus,
} from '../types';

const router = Router();

const ALLOWED_STATUSES = new Set<VerificationStatus>([
  'unverified',
  'pending',
  'action_required',
  'verified',
  'rejected',
  'suspended',
]);

const REASON_REQUIRED_STATUSES = new Set<VerificationStatus>([
  'action_required',
  'rejected',
  'suspended',
]);

async function writeAuditLog(
  client: { query: (sql: string, params: unknown[]) => Promise<unknown> },
  entry: AuditEntry
): Promise<void> {
  await client.query(
    `
    INSERT INTO audit_logs (
      actor_user_id,
      actor_role,
      action,
      entity_type,
      entity_id,
      old_value,
      new_value,
      reason,
      ip_address
    )
    VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9)
    `,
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
  adminOnly,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const client = await pool.connect();

    try {
      const requestId = req.params.id;
      const { nextStatus, reason } = (req.body ?? {}) as {
        nextStatus?: VerificationStatus;
        reason?: string;
      };

      if (!nextStatus || !ALLOWED_STATUSES.has(nextStatus)) {
        res.status(400).json({ error: 'Valid nextStatus is required' });
        return;
      }

      const trimmedReason = reason?.trim() || undefined;

      if (REASON_REQUIRED_STATUSES.has(nextStatus) && !trimmedReason) {
        res.status(400).json({ error: 'Reason is required for this decision' });
        return;
      }

      const actor = req.user;
      const actorUserId = actor?.id ?? 'system-admin-key';
      const actorRole = actor?.role ?? 'super_admin';
      const ipAddress =
        req.header('x-forwarded-for')?.split(',')[0]?.trim() || req.ip;

      await client.query('BEGIN');

      const existingRes = await client.query<{
        id: string;
        user_id?: string;
        status: VerificationStatus;
      }>(
        `
        SELECT id, user_id, status
        FROM verification_requests
        WHERE id = $1
        FOR UPDATE
        `,
        [requestId]
      );

      if (existingRes.rows.length === 0) {
        await client.query('ROLLBACK');
        res.status(404).json({ error: 'Verification request not found' });
        return;
      }

      const current = existingRes.rows[0];
      const oldStatus: VerificationStatus = current.status;

      await client.query(
        `UPDATE verification_requests SET status = $1, updated_at = NOW() WHERE id = $2`,
        [nextStatus, requestId]
      );

      if (current.user_id) {
        await client.query(
          `UPDATE users SET verification_status = $1, updated_at = NOW() WHERE id = $2`,
          [nextStatus, current.user_id]
        );
      }

      await writeAuditLog(client, {
        actorUserId,
        actorRole,
        action: 'status_changed',
        entityType: 'verification_request',
        entityId: requestId,
        oldValue: { status: oldStatus },
        newValue: { status: nextStatus },
        reason: trimmedReason,
        ipAddress,
      });

      await client.query('COMMIT');

      res.json({
        requestId,
        previousStatus: oldStatus,
        status: nextStatus,
        audited: true,
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[adminVerification] decision error:', error);
      res.status(500).json({ error: 'Failed to process verification decision' });
    } finally {
      client.release();
    }
  }
);

export default router;
