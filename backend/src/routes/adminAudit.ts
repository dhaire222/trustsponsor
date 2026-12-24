import { Router, type Response } from 'express';
import { pool } from '../db';
import type { AuthenticatedRequest } from '../types';
import { adminOnly } from '../middleware/adminOnly';
import { requireRoles } from '../middleware/authGuard';

const router = Router();

function clampLimit(value: unknown, fallback = 50, max = 200): number {
  const num = Number(value ?? fallback);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(Math.max(Math.floor(num), 1), max);
}

router.get(
  '/audit-logs',
  requireRoles('admin', 'super_admin'),
  adminOnly,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const entityType =
        typeof req.query.entityType === 'string'
          ? req.query.entityType.trim()
          : undefined;
      const entityId =
        typeof req.query.entityId === 'string'
          ? req.query.entityId.trim()
          : undefined;
      const actorUserId =
        typeof req.query.actorUserId === 'string'
          ? req.query.actorUserId.trim()
          : undefined;
      const action =
        typeof req.query.action === 'string'
          ? req.query.action.trim()
          : undefined;

      const limit = clampLimit(req.query.limit, 50, 200);
      const offsetRaw = Number(req.query.offset ?? 0);
      const offset =
        Number.isFinite(offsetRaw) && offsetRaw > 0
          ? Math.floor(offsetRaw)
          : 0;

      const conditions: string[] = [];
      const params: unknown[] = [];

      if (entityType) {
        params.push(entityType);
        conditions.push(`entity_type = $${params.length}`);
      }

      if (entityId) {
        params.push(entityId);
        conditions.push(`entity_id = $${params.length}`);
      }

      if (actorUserId) {
        params.push(actorUserId);
        conditions.push(`actor_user_id = $${params.length}`);
      }

      if (action) {
        params.push(action);
        conditions.push(`action = $${params.length}`);
      }

      const whereClause =
        conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';

      params.push(limit, offset);
      const limitParam = params.length - 1;
      const offsetParam = params.length;

      const result = await pool.query(
        `
        SELECT
          id,
          actor_user_id,
          actor_role,
          action,
          entity_type,
          entity_id,
          old_value,
          new_value,
          reason,
          ip_address,
          created_at
        FROM audit_logs${whereClause}
        ORDER BY created_at DESC, id DESC
        LIMIT $${limitParam} OFFSET $${offsetParam}
        `,
        params
      );

      res.json({
        items: result.rows,
        count: result.rows.length,
        limit,
        offset,
      });
    } catch (error) {
      console.error('[adminAudit] GET /audit-logs failed:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'تعذر جلب سجلات التدقيق',
      });
    }
  }
);

export default router;
