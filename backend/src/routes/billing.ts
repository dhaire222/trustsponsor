import { Router, type Response } from 'express';
import { pool } from '../db';
import type { AuthenticatedRequest } from '../types';

const router = Router();

const ALLOWED_PLANS = new Set(['premium_monthly', 'premium_yearly']);
const ALLOWED_PLATFORMS = new Set(['google_play', 'app_store', 'manual']);

async function writeAuditLog(
  client: { query: (sql: string, params: unknown[]) => Promise<unknown> },
  params: {
    actorUserId: string;
    actorRole?: string;
    action: string;
    entityType: string;
    entityId: string;
    oldValue?: unknown;
    newValue?: unknown;
    reason?: string;
    ipAddress?: string | null;
  }
): Promise<void> {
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
    VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9)
    `,
    [
      params.actorUserId,
      params.actorRole ?? 'promoter',
      params.action,
      params.entityType,
      params.entityId,
      params.oldValue !== undefined ? JSON.stringify(params.oldValue) : null,
      params.newValue !== undefined ? JSON.stringify(params.newValue) : null,
      params.reason ?? null,
      params.ipAddress ?? null,
    ]
  );
}

// GET /api/billing/subscriptions/me
router.get(
  '/subscriptions/me',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const { rows } = await pool.query(
        `
        SELECT *
        FROM subscriptions
        WHERE user_id = $1
          AND status IN ('active', 'grace_period')
          AND expires_at > NOW()
        ORDER BY expires_at DESC
        LIMIT 1
        `,
        [userId]
      );

      res.json({ activeSubscription: rows[0] ?? null });
    } catch (error) {
      console.error('[billing] GET /subscriptions/me error:', error);
      res.status(500).json({ error: 'Failed to fetch active subscription' });
    }
  }
);

// POST /api/billing/subscriptions/sync
router.post(
  '/subscriptions/sync',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const client = await pool.connect();

    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const {
        plan_code,
        store_platform,
        store_transaction_id,
        expires_at,
      } = (req.body ?? {}) as {
        plan_code?: string;
        store_platform?: string;
        store_transaction_id?: string;
        expires_at?: string;
      };

      if (!plan_code || !ALLOWED_PLANS.has(plan_code)) {
        res.status(400).json({ error: 'Invalid plan_code' });
        return;
      }

      if (!store_platform || !ALLOWED_PLATFORMS.has(store_platform)) {
        res.status(400).json({ error: 'Invalid store_platform' });
        return;
      }

      const txId =
        typeof store_transaction_id === 'string'
          ? store_transaction_id.trim()
          : '';
      const parsedExpiry =
        typeof expires_at === 'string' ? new Date(expires_at) : new Date(NaN);

      if (!txId || Number.isNaN(parsedExpiry.getTime())) {
        res.status(400).json({ error: 'Missing transaction details' });
        return;
      }

      await client.query('BEGIN');

      const { rows } = await client.query(
        `
        INSERT INTO subscriptions (
          user_id,
          plan_code,
          store_platform,
          store_transaction_id,
          status,
          starts_at,
          expires_at
        )
        VALUES ($1, $2, $3, $4, 'active', NOW(), $5)
        ON CONFLICT (store_transaction_id) DO UPDATE
        SET
          plan_code = EXCLUDED.plan_code,
          store_platform = EXCLUDED.store_platform,
          status = 'active',
          expires_at = EXCLUDED.expires_at
        RETURNING *
        `,
        [userId, plan_code, store_platform, txId, parsedExpiry.toISOString()]
      );

      const subscription = rows[0];

      await writeAuditLog(client, {
        actorUserId: userId,
        actorRole: req.user?.role,
        action: 'subscription.synced',
        entityType: 'subscription',
        entityId: String(subscription.id),
        newValue: {
          plan_code,
          store_platform,
          store_transaction_id: txId,
          expires_at: parsedExpiry.toISOString(),
        },
        ipAddress:
          req.header('x-forwarded-for')?.split(',')[0]?.trim() || req.ip,
      });

      await client.query('COMMIT');
      res.status(201).json(subscription);
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[billing] POST /subscriptions/sync error:', error);
      res.status(500).json({ error: 'Failed to sync subscription' });
    } finally {
      client.release();
    }
  }
);

// POST /api/billing/sponsorships
router.post(
  '/sponsorships',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const {
        promoter_user_id,
        conversation_id,
        title,
        amount_cents,
        currency = 'USD',
      } = (req.body ?? {}) as {
        promoter_user_id?: string;
        conversation_id?: string | null;
        title?: string;
        amount_cents?: number;
        currency?: string;
      };

      const trimmedTitle = typeof title === 'string' ? title.trim() : '';
      if (
        !promoter_user_id ||
        !trimmedTitle ||
        !Number.isInteger(amount_cents) ||
        (amount_cents ?? 0) <= 0
      ) {
        res.status(400).json({ error: 'Invalid sponsorship payload' });
        return;
      }

      const normalizedCurrency =
        typeof currency === 'string' && currency.trim()
          ? currency.trim().toUpperCase()
          : 'USD';

      const { rows } = await pool.query(
        `
        INSERT INTO sponsorships (
          conversation_id,
          sponsor_user_id,
          promoter_user_id,
          title,
          amount_cents,
          currency
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
        `,
        [
          conversation_id ?? null,
          userId,
          promoter_user_id,
          trimmedTitle,
          amount_cents,
          normalizedCurrency,
        ]
      );

      res.status(201).json(rows[0]);
    } catch (error) {
      console.error('[billing] POST /sponsorships error:', error);
      res.status(500).json({ error: 'Failed to create sponsorship' });
    }
  }
);

// POST /api/billing/sponsorships/:id/pay
router.post(
  '/sponsorships/:id/pay',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const client = await pool.connect();

    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const { provider = 'stripe', provider_ref } = (req.body ?? {}) as {
        provider?: string;
        provider_ref?: string;
      };

      await client.query('BEGIN');

      const { rows: spRows } = await client.query(
        `
        SELECT *
        FROM sponsorships
        WHERE id = $1 AND sponsor_user_id = $2
        FOR UPDATE
        `,
        [req.params.id, userId]
      );

      const sp = spRows[0];
      if (!sp) {
        await client.query('ROLLBACK');
        res.status(404).json({ error: 'Sponsorship not found' });
        return;
      }

      if (sp.status === 'funded') {
        await client.query('ROLLBACK');
        res.status(409).json({ error: 'Sponsorship is already funded' });
        return;
      }

      const txRef =
        typeof provider_ref === 'string' && provider_ref.trim()
          ? provider_ref.trim()
          : `tx_${Date.now()}`;

      const { rows: txRows } = await client.query(
        `
        INSERT INTO payment_transactions (
          sponsorship_id,
          user_id,
          provider,
          provider_ref,
          amount_cents,
          currency,
          status
        )
        VALUES ($1, $2, $3, $4, $5, $6, 'succeeded')
        RETURNING *
        `,
        [sp.id, userId, provider, txRef, sp.amount_cents, sp.currency]
      );

      await client.query(
        `UPDATE sponsorships SET status = 'funded', updated_at = NOW() WHERE id = $1`,
        [sp.id]
      );

      await writeAuditLog(client, {
        actorUserId: userId,
        actorRole: req.user?.role,
        action: 'sponsorship.funded',
        entityType: 'sponsorship',
        entityId: String(sp.id),
        oldValue: { status: sp.status },
        newValue: { status: 'funded', provider, provider_ref: txRef },
        ipAddress:
          req.header('x-forwarded-for')?.split(',')[0]?.trim() || req.ip,
      });

      await client.query('COMMIT');

      res.status(201).json({
        sponsorshipStatus: 'funded',
        transaction: txRows[0],
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[billing] POST /sponsorships/:id/pay error:', error);
      res.status(500).json({ error: 'Failed to process sponsorship payment' });
    } finally {
      client.release();
    }
  }
);

export default router;
