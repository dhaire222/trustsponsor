import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { requireRoles } from '../middleware/authGuard';

const router = Router();

type DbClient = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
};

const getDb = (req: Request) => (req as Request & { db: DbClient }).db;

router.post('/auth/login', async (req: Request, res: Response) => {
  const { email } = req.body as { email?: string };
  if (!email) return res.status(400).json({ error: 'email is required' });

  const db = getDb(req);
  const { rows } = await db.query(
    'SELECT id, email, role, display_name, verification_status FROM users WHERE email = $1',
    [email.toLowerCase().trim()]
  );
  if (!rows[0]) return res.status(401).json({ error: 'Invalid credentials' });

  const tokenPayload = Buffer.from(JSON.stringify(rows[0])).toString('base64url');
  return res.json({ user: rows[0], token: `dev.${tokenPayload}.sig` });
});

router.get('/offers', async (req: Request, res: Response) => {
  const db = getDb(req);
  const { rows } = await db.query(
    `SELECT o.*, u.display_name AS organization_name
     FROM sponsorship_offers o
     JOIN users u ON u.id = o.organization_id
     WHERE o.status = 'open'
     ORDER BY o.created_at DESC`
  );
  return res.json({ offers: rows });
});

router.post('/offers', requireRoles('organization', 'admin'), async (req: Request, res: Response) => {
  const actor = req.user!;
  const { title, sport, region, budgetAmount, currency = 'USD' } = req.body as {
    title?: string;
    sport?: string;
    region?: string;
    budgetAmount?: number;
    currency?: string;
  };
  if (!title || !sport || !region || !budgetAmount) {
    return res.status(400).json({ error: 'Missing offer fields' });
  }

  const db = getDb(req);
  const { rows } = await db.query(
    `INSERT INTO sponsorship_offers (organization_id, title, sport, region, budget_amount, currency)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [actor.id, title, sport, region, budgetAmount, currency]
  );

  await db.query(
    `INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)
     VALUES ($1, 'offer_created', 'offer', $2, $3::jsonb)`,
    [actor.id, String(rows[0].id), JSON.stringify({ title, budgetAmount })]
  );
  return res.status(201).json({ offer: rows[0] });
});

router.post('/offers/:offerId/apply', requireRoles('promoter'), async (req: Request, res: Response) => {
  const actor = req.user!;
  const { pitch, proposedFee } = req.body as { pitch?: string; proposedFee?: number };
  if (!pitch || !proposedFee) return res.status(400).json({ error: 'pitch and proposedFee required' });

  const db = getDb(req);
  const { rows } = await db.query(
    `INSERT INTO applications (offer_id, promoter_id, pitch, proposed_fee)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [req.params.offerId, actor.id, pitch, proposedFee]
  );
  return res.status(201).json({ application: rows[0] });
});

router.get('/contracts', async (req: Request, res: Response) => {
  const actor = req.user!;
  const db = getDb(req);
  const { rows } = await db.query(
    `SELECT * FROM contracts
     WHERE organization_id = $1 OR promoter_id = $1
     ORDER BY created_at DESC`,
    [actor.id]
  );
  return res.json({ contracts: rows });
});

router.get('/contracts/:contractId/messages', async (req: Request, res: Response) => {
  const db = getDb(req);
  const { rows } = await db.query(
    'SELECT * FROM messages WHERE contract_id = $1 ORDER BY created_at ASC',
    [req.params.contractId]
  );
  return res.json({ messages: rows });
});

router.post('/contracts/:contractId/messages', async (req: Request, res: Response) => {
  const actor = req.user!;
  const { body } = req.body as { body?: string };
  if (!body?.trim()) return res.status(400).json({ error: 'Message body required' });

  const db = getDb(req);
  const msgId = crypto.randomUUID();
  const { rows } = await db.query(
    `INSERT INTO messages (id, contract_id, sender_id, body)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [msgId, req.params.contractId, actor.id, body.trim()]
  );
  return res.status(201).json({ message: rows[0] });
});

export default router;
