import { Router, Request, Response } from 'express';
import { Pool } from 'pg';
import { AuthUser } from '../types';

const router = Router();
type DbReq = Request & { db?: Pool; user?: AuthUser };

router.get('/subscriptions/me', async (req: DbReq, res: Response) => {
  if (!req.user?.id || !req.db) return res.status(401).json({ error: 'Unauthorized' });
  const { rows } = await req.db.query(
    `SELECT * FROM subscriptions
     WHERE user_id = $1 AND status IN ('active', 'grace_period') AND expires_at > NOW()
     ORDER BY expires_at DESC LIMIT 1`,
    [req.user.id]
  );
  res.json({ activeSubscription: rows[0] ?? null });
});

router.post('/subscriptions/sync', async (req: DbReq, res: Response) => {
  if (!req.user?.id || !req.db) return res.status(401).json({ error: 'Unauthorized' });
  const { plan_code, store_platform, store_transaction_id, expires_at } = req.body ?? {};
  if (!['premium_monthly', 'premium_yearly'].includes(plan_code)) {
    return res.status(400).json({ error: 'Invalid plan_code' });
  }
  if (!['google_play', 'app_store', 'manual'].includes(store_platform)) {
    return res.status(400).json({ error: 'Invalid store_platform' });
  }
  if (!store_transaction_id || !expires_at) {
    return res.status(400).json({ error: 'Missing transaction details' });
  }

  const { rows } = await req.db.query(
    `INSERT INTO subscriptions (user_id, plan_code, store_platform, store_transaction_id, status, starts_at, expires_at)
     VALUES ($1, $2, $3, $4, 'active', NOW(), $5)
     ON CONFLICT (store_transaction_id) DO UPDATE
     SET status = 'active', expires_at = EXCLUDED.expires_at
     RETURNING *`,
    [req.user.id, plan_code, store_platform, store_transaction_id, expires_at]
  );
  res.status(201).json(rows[0]);
});

router.post('/sponsorships', async (req: DbReq, res: Response) => {
  if (!req.user?.id || !req.db) return res.status(401).json({ error: 'Unauthorized' });
  const { promoter_user_id, conversation_id, title, amount_cents, currency = 'USD' } = req.body ?? {};
  if (!promoter_user_id || !title || !Number.isInteger(amount_cents) || amount_cents <= 0) {
    return res.status(400).json({ error: 'Invalid sponsorship payload' });
  }

  const { rows } = await req.db.query(
    `INSERT INTO sponsorships (conversation_id, sponsor_user_id, promoter_user_id, title, amount_cents, currency)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [conversation_id ?? null, req.user.id, promoter_user_id, String(title).trim(), amount_cents, String(currency).toUpperCase()]
  );
  res.status(201).json(rows[0]);
});

router.post('/sponsorships/:id/pay', async (req: DbReq, res: Response) => {
  if (!req.user?.id || !req.db) return res.status(401).json({ error: 'Unauthorized' });
  const { provider = 'stripe', provider_ref } = req.body ?? {};

  const client = await req.db.connect();
  try {
    await client.query('BEGIN');
    const { rows: spRows } = await client.query(
      `SELECT * FROM sponsorships WHERE id = $1 AND sponsor_user_id = $2`,
      [req.params.id, req.user.id]
    );
    const sp = spRows[0];
    if (!sp) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Sponsorship not found' });
    }

    const { rows: txRows } = await client.query(
      `INSERT INTO payment_transactions (sponsorship_id, user_id, provider, provider_ref, amount_cents, currency, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'succeeded')
       RETURNING *`,
      [sp.id, req.user.id, provider, provider_ref ?? `tx_${Date.now()}`, sp.amount_cents, sp.currency]
    );

    await client.query(`UPDATE sponsorships SET status = 'funded' WHERE id = $1`, [sp.id]);
    await client.query('COMMIT');
    res.status(201).json({ sponsorshipStatus: 'funded', transaction: txRows[0] });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
});

export default router;
