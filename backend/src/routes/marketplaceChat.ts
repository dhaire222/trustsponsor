import { Router, Request, Response } from 'express';
import { Pool } from 'pg';
import { AuthUser } from '../types';

const router = Router();
type DbReq = Request & { db?: Pool; user?: AuthUser };

router.get('/profile/me', async (req: DbReq, res: Response) => {
  if (!req.user?.id || !req.db) return res.status(401).json({ error: 'Unauthorized' });
  const { rows } = await req.db.query(
    `SELECT u.id, u.account_type, u.kyc_status, u.display_name, u.bio,
            u.sport_category, u.avatar_url, u.is_verified_badge,
            p.company_name, p.registration_number, p.website_url, p.social_links, p.team_roster_size, p.country_code
     FROM users u
     LEFT JOIN profile_details p ON p.user_id = u.id
     WHERE u.id = $1`,
    [req.user.id]
  );
  res.json(rows[0] ?? null);
});

router.patch('/profile/me', async (req: DbReq, res: Response) => {
  if (!req.user?.id || !req.db) return res.status(401).json({ error: 'Unauthorized' });
  const { account_type, display_name, bio, sport_category, avatar_url, company_name, website_url, country_code } = req.body ?? {};
  await req.db.query(
    `UPDATE users
     SET account_type = COALESCE($2, account_type),
         display_name = COALESCE($3, display_name),
         bio = COALESCE($4, bio),
         sport_category = COALESCE($5, sport_category),
         avatar_url = COALESCE($6, avatar_url),
         updated_at = NOW()
     WHERE id = $1`,
    [req.user.id, account_type, display_name, bio, sport_category, avatar_url]
  );
  await req.db.query(
    `INSERT INTO profile_details (user_id, company_name, website_url, country_code)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id) DO UPDATE
     SET company_name = COALESCE(EXCLUDED.company_name, profile_details.company_name),
         website_url = COALESCE(EXCLUDED.website_url, profile_details.website_url),
         country_code = COALESCE(EXCLUDED.country_code, profile_details.country_code),
         updated_at = NOW()`,
    [req.user.id, company_name ?? null, website_url ?? null, country_code ?? null]
  );
  res.json({ ok: true });
});

router.post('/conversations', async (req: DbReq, res: Response) => {
  if (!req.user?.id || !req.db) return res.status(401).json({ error: 'Unauthorized' });
  const { promoter_user_id } = req.body ?? {};
  if (!promoter_user_id || promoter_user_id === req.user.id) {
    return res.status(400).json({ error: 'Invalid promoter_user_id' });
  }
  const { rows: senderRows } = await req.db.query('SELECT kyc_status FROM users WHERE id = $1', [req.user.id]);
  if (senderRows[0]?.kyc_status !== 'verified') {
    return res.status(403).json({ error: 'KYC verification required before messaging' });
  }
  const { rows } = await req.db.query(
    `INSERT INTO conversations (sponsor_user_id, promoter_user_id)
     VALUES ($1, $2)
     ON CONFLICT (sponsor_user_id, promoter_user_id)
     DO UPDATE SET status = 'active'
     RETURNING *`,
    [req.user.id, promoter_user_id]
  );
  res.status(201).json(rows[0]);
});

router.get('/conversations/:id/messages', async (req: DbReq, res: Response) => {
  if (!req.user?.id || !req.db) return res.status(401).json({ error: 'Unauthorized' });
  const { rows } = await req.db.query(
    `SELECT m.*
     FROM messages m
     JOIN conversations c ON c.id = m.conversation_id
     WHERE m.conversation_id = $1 AND (c.sponsor_user_id = $2 OR c.promoter_user_id = $2)
     ORDER BY m.created_at ASC
     LIMIT 100`,
    [req.params.id, req.user.id]
  );
  res.json(rows);
});

router.post('/conversations/:id/messages', async (req: DbReq, res: Response) => {
  if (!req.user?.id || !req.db) return res.status(401).json({ error: 'Unauthorized' });
  const body = String(req.body?.body ?? '').trim();
  if (!body) return res.status(400).json({ error: 'Message body is required' });

  const client = await req.db.connect();
  try {
    await client.query('BEGIN');
    const { rows: convRows } = await client.query(
      `SELECT id FROM conversations
       WHERE id = $1 AND status = 'active' AND (sponsor_user_id = $2 OR promoter_user_id = $2)`,
      [req.params.id, req.user.id]
    );
    if (!convRows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Conversation not found' });
    }
    const { rows } = await client.query(
      `INSERT INTO messages (conversation_id, sender_id, body)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [req.params.id, req.user.id, body]
    );
    await client.query('UPDATE conversations SET last_message_at = NOW() WHERE id = $1', [req.params.id]);
    await client.query('COMMIT');
    res.status(201).json(rows[0]);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
});

export default router;
