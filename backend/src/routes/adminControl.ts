import { Router, type Response } from 'express';
import { pool } from '../db';
import type { AuthenticatedRequest, UserRole } from '../types';
import { adminOnly } from '../middleware/adminOnly';
import { requireRoles } from '../middleware/authGuard';

const router = Router();

const ALLOWED_ROLES = new Set<UserRole>([
  'promoter',
  'organization',
  'sponsor',
  'admin',
  'super_admin',
]);

async function writeAuditLog(params: {
  req: AuthenticatedRequest;
  action: string;
  entityType: string;
  entityId: string;
  newValue?: unknown;
  reason?: string;
}): Promise<void> {
  const actor = params.req.user;
  const ipAddress =
    params.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    params.req.ip ||
    null;

  await pool.query(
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
    VALUES ($1, $2, $3, $4, $5, NULL, $6::jsonb, $7, $8)
    `,
    [
      actor?.id ?? 'system-admin-key',
      actor?.role ?? 'super_admin',
      params.action,
      params.entityType,
      params.entityId,
      params.newValue !== undefined ? JSON.stringify(params.newValue) : null,
      params.reason ?? null,
      ipAddress,
    ]
  );
}

router.post(
  '/users',
  requireRoles('admin', 'super_admin'),
  adminOnly,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const {
        email,
        phone,
        display_name,
        role = 'promoter',
        email_verified = false,
        phone_verified = false,
      } = (req.body ?? {}) as {
        email?: unknown;
        phone?: unknown;
        display_name?: unknown;
        role?: unknown;
        email_verified?: unknown;
        phone_verified?: unknown;
      };

      const normalizedEmail =
        typeof email === 'string' && email.trim()
          ? email.trim().toLowerCase()
          : null;
      const normalizedPhone =
        typeof phone === 'string' && phone.trim() ? phone.trim() : null;
      const normalizedDisplayName =
        typeof display_name === 'string' && display_name.trim()
          ? display_name.trim()
          : null;

      if (!normalizedEmail && !normalizedPhone) {
        res.status(400).json({
          error: 'يجب إدخال بريد إلكتروني أو رقم هاتف',
        });
        return;
      }

      const requestedRole = typeof role === 'string' ? role.trim() : 'promoter';
      const safeRole: UserRole = ALLOWED_ROLES.has(requestedRole as UserRole)
        ? (requestedRole as UserRole)
        : 'promoter';

      if (safeRole === 'super_admin' && req.user?.role !== 'super_admin') {
        res.status(403).json({
          error: 'فقط super_admin يمكنه إنشاء حساب super_admin',
        });
        return;
      }

      const result = await pool.query(
        `
        INSERT INTO users (
          email,
          phone,
          display_name,
          role,
          email_verified,
          phone_verified
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id, email, phone, display_name, role, email_verified, phone_verified
        `,
        [
          normalizedEmail,
          normalizedPhone,
          normalizedDisplayName,
          safeRole,
          Boolean(email_verified),
          Boolean(phone_verified),
        ]
      );

      const createdUser = result.rows[0];

      await writeAuditLog({
        req,
        action: 'user.create',
        entityType: 'user',
        entityId: String(createdUser.id),
        newValue: createdUser,
      });

      res.status(201).json({ ok: true, user: createdUser });
    } catch (err: unknown) {
      const pgErr = err as { code?: string };
      if (pgErr?.code === '23505') {
        res.status(409).json({
          error: 'الحساب موجود مسبقاً بنفس البريد أو الهاتف',
        });
        return;
      }

      console.error('Admin create user error:', err);
      res.status(500).json({
        error: 'تعذر إنشاء الحساب الجديد',
      });
    }
  }
);

export default router;
