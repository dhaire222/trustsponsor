import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { pool } from '../db';
import { requireRoles } from '../middleware/authGuard';
import type { AuthenticatedRequest } from '../types';

const router = Router();

const ALLOWED_DOC_TYPES = new Set([
  'id_front',
  'id_back',
  'selfie',
  'commercial_register',
  'tax_cert',
  'club_license',
]);

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'application/pdf',
]);

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB

function getExtensionFromMime(mimeType: string): string {
  switch (mimeType) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'application/pdf':
      return 'pdf';
    default:
      return 'bin';
  }
}

router.post(
  '/verifications/documents',
  requireRoles('promoter', 'organization'),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const client = await pool.connect();

    try {
      const actor = req.user;
      if (!actor?.id) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const { requestId, docType, mimeType, base64Content } = (req.body ??
        {}) as {
        requestId?: string;
        docType?: string;
        mimeType?: string;
        base64Content?: string;
      };

      const trimmedRequestId =
        typeof requestId === 'string' ? requestId.trim() : '';
      const trimmedDocType = typeof docType === 'string' ? docType.trim() : '';
      const trimmedMimeType =
        typeof mimeType === 'string' ? mimeType.trim().toLowerCase() : '';

      if (
        !trimmedRequestId ||
        !trimmedDocType ||
        !ALLOWED_DOC_TYPES.has(trimmedDocType)
      ) {
        res
          .status(400)
          .json({ error: 'Invalid verification request or docType' });
        return;
      }

      if (!trimmedMimeType || !ALLOWED_MIME_TYPES.has(trimmedMimeType)) {
        res.status(400).json({ error: 'Unsupported mimeType' });
        return;
      }

      if (typeof base64Content !== 'string' || !base64Content.trim()) {
        res.status(400).json({ error: 'Document content is required' });
        return;
      }

      const cleanedBase64 = base64Content.replace(
        /^data:[^;]+;base64,/,
        ''
      );
      const buffer = Buffer.from(cleanedBase64, 'base64');

      if (buffer.length === 0 || buffer.length > MAX_BYTES) {
        res.status(400).json({ error: 'Invalid file size' });
        return;
      }

      const sha256Hash = crypto
        .createHash('sha256')
        .update(buffer)
        .digest('hex');
      const ext = getExtensionFromMime(trimmedMimeType);
      const storageKey = `kyc/${actor.id}/${trimmedRequestId}/${trimmedDocType}-${Date.now()}.${ext}`;
      const ipAddress =
        req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
        req.ip ||
        null;

      await client.query('BEGIN');

      const reqCheck = await client.query<{ id: string; user_id: string }>(
        `
        SELECT id, user_id
        FROM verification_requests
        WHERE id = $1
        LIMIT 1
        `,
        [trimmedRequestId]
      );

      const verificationReq = reqCheck.rows[0];
      if (!verificationReq) {
        await client.query('ROLLBACK');
        res.status(404).json({ error: 'Verification request not found' });
        return;
      }

      if (verificationReq.user_id !== actor.id) {
        await client.query('ROLLBACK');
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      const docInsert = await client.query<{ id: string }>(
        `
        INSERT INTO verification_documents (
          verification_request_id,
          doc_type,
          storage_key,
          mime_type,
          sha256_hash
        )
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id
        `,
        [
          trimmedRequestId,
          trimmedDocType,
          storageKey,
          trimmedMimeType,
          sha256Hash,
        ]
      );

      const docId = String(docInsert.rows[0]?.id ?? trimmedRequestId);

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
        VALUES ($1, $2, 'doc_uploaded', 'verification_document', $3, NULL, $4::jsonb, NULL, $5)
        `,
        [
          actor.id,
          actor.role ?? 'promoter',
          docId,
          JSON.stringify({
            requestId: trimmedRequestId,
            docType: trimmedDocType,
            mimeType: trimmedMimeType,
            sha256Hash,
          }),
          ipAddress,
        ]
      );

      await client.query('COMMIT');

      res.status(201).json({
        requestId: trimmedRequestId,
        docType: trimmedDocType,
        storageKey,
        sha256Hash,
        uploaded: true,
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error(
        '[verificationUpload] POST /verifications/documents error:',
        error
      );
      res.status(500).json({ error: 'Failed to upload document' });
    } finally {
      client.release();
    }
  }
);

export default router;
