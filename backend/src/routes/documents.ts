import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { pool } from '../db';
import { adminOnly } from '../middleware/adminOnly';
import { requireRoles } from '../middleware/authGuard';
import type { AuthenticatedRequest } from '../types';

const router = Router();

const EXPIRES_IN_SECONDS = 60;

function buildSignedUrl(docId: string, expiresInSeconds: number): string {
  const baseUrl =
    process.env.STORAGE_SIGNED_URL_BASE?.trim() ||
    'https://private-storage.example.invalid/signed';
  const secret = process.env.STORAGE_SIGNING_SECRET?.trim();
  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const encodedId = encodeURIComponent(docId);

  if (!secret) {
    return `${baseUrl}/${encodedId}?ttl=${expiresInSeconds}&exp=${expiresAt}`;
  }

  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${docId}:${expiresAt}`)
    .digest('hex');

  return `${baseUrl}/${encodedId}?ttl=${expiresInSeconds}&exp=${expiresAt}&sig=${signature}`;
}

router.post(
  '/documents/:docId/signed-url',
  requireRoles('admin', 'super_admin'),
  adminOnly,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const docId = String(req.params.docId ?? '').trim();
      if (!docId) {
        res.status(400).json({ error: 'docId is required' });
        return;
      }

      const actor = req.user;
      const actorUserId = actor?.id ?? 'system-admin-key';
      const actorRole = actor?.role ?? 'super_admin';
      const ipAddress =
        req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
        req.ip ||
        null;

      const docRes = await pool.query<{ id: string }>(
        `SELECT id FROM verification_documents WHERE id = $1 LIMIT 1`,
        [docId]
      );

      if (docRes.rows.length === 0) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }

      const signedUrl = buildSignedUrl(docId, EXPIRES_IN_SECONDS);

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
        VALUES ($1, $2, 'doc_viewed', 'verification_document', $3, NULL, $4::jsonb, $5, $6)
        `,
        [
          actorUserId,
          actorRole,
          docId,
          JSON.stringify({ expiresInSeconds: EXPIRES_IN_SECONDS }),
          'Generated short-lived signed URL',
          ipAddress,
        ]
      );

      res.json({
        docId,
        signedUrl,
        expiresInSeconds: EXPIRES_IN_SECONDS,
      });
    } catch (error) {
      console.error(
        '[documents] POST /documents/:docId/signed-url error:',
        error
      );
      res.status(500).json({ error: 'Failed to generate signed URL' });
    }
  }
);

export default router;
