import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { requireRoles } from '../middleware/authGuard';

const router = Router();

const ALLOWED_DOC_TYPES = new Set([
  'id_front',
  'id_back',
  'selfie',
  'commercial_register',
  'tax_cert',
  'club_license',
]);

router.post(
  '/verifications/documents',
  requireRoles('promoter', 'organization'),
  async (req: Request, res: Response) => {
    const actor = req.user!;
    const { requestId, docType, mimeType, base64Content } = req.body as {
      requestId?: string;
      docType?: string;
      mimeType?: string;
      base64Content?: string;
    };

    if (!requestId || !docType || !ALLOWED_DOC_TYPES.has(docType)) {
      return res.status(400).json({ error: 'Invalid verification request or docType' });
    }

    if (!mimeType || !['image/jpeg', 'image/png', 'application/pdf'].includes(mimeType)) {
      return res.status(400).json({ error: 'Unsupported mimeType' });
    }

    if (!base64Content) {
      return res.status(400).json({ error: 'Document content is required' });
    }

    const buffer = Buffer.from(base64Content, 'base64');
    const maxBytes = 8 * 1024 * 1024; // 8 MB
    if (buffer.length === 0 || buffer.length > maxBytes) {
      return res.status(400).json({ error: 'Invalid file size' });
    }

    const sha256Hash = crypto.createHash('sha256').update(buffer).digest('hex');
    const storageKey = `kyc/${actor.id}/${requestId}/${docType}-${Date.now()}`;

    const db = (
      req as Request & {
        db: { query: (sql: string, params: unknown[]) => Promise<unknown> };
      }
    ).db;

    await db.query(
      `INSERT INTO verification_documents
        (verification_request_id, doc_type, storage_key, mime_type, sha256_hash)
       VALUES ($1,$2,$3,$4,$5)`,
      [requestId, docType, storageKey, mimeType, sha256Hash]
    );

    return res.status(201).json({
      requestId,
      docType,
      storageKey,
      sha256Hash,
      uploaded: true,
    });
  }
);

export default router;
