import { Router, Request, Response } from 'express';
import { requireRoles } from '../middleware/authGuard';

const router = Router();

router.get(
  '/audit-logs',
  requireRoles('admin', 'super_admin'),
  async (req: Request, res: Response) => {
    const entityType = req.query.entityType as string | undefined;
    const entityId = req.query.entityId as string | undefined;
    const limitRaw = Number(req.query.limit ?? 50);
    const limit = Number.isFinite(limitRaw)
      ? Math.min(Math.max(limitRaw, 1), 200)
      : 50;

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

    params.push(limit);
    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const db = (
      req as Request & {
        db: {
          query: (
            sql: string,
            params: unknown[]
          ) => Promise<{ rows: Record<string, unknown>[] }>;
        };
      }
    ).db;

    const result = await db.query(
      `SELECT id, actor_user_id, actor_role, action, entity_type, entity_id,
              old_value, new_value, reason, ip_address, created_at
       FROM audit_logs
       ${whereClause}
       ORDER BY created_at DESC, id DESC
       LIMIT $${params.length}`,
      params
    );

    return res.json({ items: result.rows, count: result.rows.length });
  }
);

export default router;
