import { Router, Request, Response } from 'express';
import { requireRoles } from '../middleware/authGuard';

const router = Router();

router.post(
  '/documents/:docId/signed-url',
  requireRoles('admin', 'super_admin'),
  async (req: Request, res: Response) => {
    const docId = req.params.docId;
    const actor = req.user!;
    const db = (
      req as Request & {
        db: { query: (sql: string, params: unknown[]) => Promise<unknown> };
      }
    ).db;

    // Replace with real S3/R2/Supabase short-lived signed URL generation
    const expiresInSeconds = 60;
    const signedUrl = `https://private-storage.example.invalid/signed/${encodeURIComponent(docId)}?ttl=${expiresInSeconds}`;

    await db.query(
      `INSERT INTO audit_logs
        (actor_user_id, actor_role, action, entity_type, entity_id, reason, ip_address)
       VALUES ($1,$2,'doc_viewed','verification_document',$3,$4,$5)`,
      [actor.id, actor.role, docId, 'Generated short-lived signed URL', req.ip ?? null]
    );

    return res.json({ docId, signedUrl, expiresInSeconds });
  }
);

export default router;
