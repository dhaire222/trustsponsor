import { Router, type Response } from 'express';
import { pool } from '../db';
import type { AuthenticatedRequest } from '../types';

const router = Router();

async function writeAuditLog(
  client: { query: (sql: string, params: unknown[]) => Promise<unknown> },
  params: {
    actorUserId: string;
    actorRole?: string;
    action: string;
    entityType: string;
    entityId: string;
    newValue?: unknown;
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
    VALUES ($1, $2, $3, $4, $5, NULL, $6::jsonb, NULL, $7)
    `,
    [
      params.actorUserId,
      params.actorRole ?? 'promoter',
      params.action,
      params.entityType,
      params.entityId,
      params.newValue !== undefined ? JSON.stringify(params.newValue) : null,
      params.ipAddress ?? null,
    ]
  );
}

// GET /api/marketplace-chat/profile/me
router.get(
  '/profile/me',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const { rows } = await pool.query(
        `
        SELECT
          u.id,
          u.account_type,
          u.kyc_status,
          u.display_name,
          u.bio,
          u.sport_category,
          u.avatar_url,
          u.is_verified_badge,
          p.company_name,
          p.registration_number,
          p.website_url,
          p.social_links,
          p.team_roster_size,
          p.country_code
        FROM users u
        LEFT JOIN profile_details p ON p.user_id = u.id
        WHERE u.id = $1
        LIMIT 1
        `,
        [userId]
      );

      res.json(rows[0] ?? null);
    } catch (error) {
      console.error('[marketplaceChat] GET /profile/me error:', error);
      res.status(500).json({ error: 'Failed to fetch profile' });
    }
  }
);

// PATCH /api/marketplace-chat/profile/me
router.patch(
  '/profile/me',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const client = await pool.connect();

    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const {
        account_type,
        display_name,
        bio,
        sport_category,
        avatar_url,
        company_name,
        website_url,
        country_code,
      } = (req.body ?? {}) as {
        account_type?: string | null;
        display_name?: string | null;
        bio?: string | null;
        sport_category?: string | null;
        avatar_url?: string | null;
        company_name?: string | null;
        website_url?: string | null;
        country_code?: string | null;
      };

      await client.query('BEGIN');

      await client.query(
        `
        UPDATE users
        SET
          account_type = COALESCE($2, account_type),
          display_name = COALESCE($3, display_name),
          bio = COALESCE($4, bio),
          sport_category = COALESCE($5, sport_category),
          avatar_url = COALESCE($6, avatar_url),
          updated_at = NOW()
        WHERE id = $1
        `,
        [
          userId,
          account_type ?? null,
          display_name ?? null,
          bio ?? null,
          sport_category ?? null,
          avatar_url ?? null,
        ]
      );

      await client.query(
        `
        INSERT INTO profile_details (
          user_id,
          company_name,
          website_url,
          country_code
        )
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (user_id) DO UPDATE
        SET
          company_name = COALESCE(EXCLUDED.company_name, profile_details.company_name),
          website_url = COALESCE(EXCLUDED.website_url, profile_details.website_url),
          country_code = COALESCE(EXCLUDED.country_code, profile_details.country_code),
          updated_at = NOW()
        `,
        [
          userId,
          company_name ?? null,
          website_url ?? null,
          country_code ?? null,
        ]
      );

      await writeAuditLog(client, {
        actorUserId: userId,
        actorRole: req.user?.role,
        action: 'profile.updated',
        entityType: 'user_profile',
        entityId: String(userId),
        newValue: {
          account_type: account_type ?? undefined,
          display_name: display_name ?? undefined,
          sport_category: sport_category ?? undefined,
          company_name: company_name ?? undefined,
          country_code: country_code ?? undefined,
        },
        ipAddress:
          req.header('x-forwarded-for')?.split(',')[0]?.trim() || req.ip || null,
      });

      await client.query('COMMIT');
      res.json({ ok: true });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[marketplaceChat] PATCH /profile/me error:', error);
      res.status(500).json({ error: 'Failed to update profile' });
    } finally {
      client.release();
    }
  }
);

// POST /api/marketplace-chat/conversations
router.post(
  '/conversations',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const { promoter_user_id } = (req.body ?? {}) as {
        promoter_user_id?: string;
      };

      const promoterId =
        typeof promoter_user_id === 'string' ? promoter_user_id.trim() : '';
      if (!promoterId || promoterId === userId) {
        res.status(400).json({ error: 'Invalid promoter_user_id' });
        return;
      }

      const { rows: senderRows } = await pool.query<{ kyc_status: string }>(
        `SELECT kyc_status FROM users WHERE id = $1 LIMIT 1`,
        [userId]
      );

      if (senderRows[0]?.kyc_status !== 'verified') {
        res.status(403).json({
          error: 'KYC verification required before messaging',
        });
        return;
      }

      const { rows } = await pool.query(
        `
        INSERT INTO conversations (sponsor_user_id, promoter_user_id)
        VALUES ($1, $2)
        ON CONFLICT (sponsor_user_id, promoter_user_id) DO UPDATE
        SET status = 'active'
        RETURNING *
        `,
        [userId, promoterId]
      );

      res.status(201).json(rows[0]);
    } catch (error) {
      console.error('[marketplaceChat] POST /conversations error:', error);
      res.status(500).json({ error: 'Failed to create conversation' });
    }
  }
);

// GET /api/marketplace-chat/conversations/:id/messages
router.get(
  '/conversations/:id/messages',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const { rows } = await pool.query(
        `
        SELECT m.*
        FROM messages m
        JOIN conversations c ON c.id = m.conversation_id
        WHERE m.conversation_id = $1
          AND (c.sponsor_user_id = $2 OR c.promoter_user_id = $2)
        ORDER BY m.created_at ASC
        LIMIT 100
        `,
        [req.params.id, userId]
      );

      res.json(rows);
    } catch (error) {
      console.error(
        '[marketplaceChat] GET /conversations/:id/messages error:',
        error
      );
      res.status(500).json({ error: 'Failed to fetch messages' });
    }
  }
);

// POST /api/marketplace-chat/conversations/:id/messages
router.post(
  '/conversations/:id/messages',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const client = await pool.connect();

    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const body = String(
        (req.body as { body?: unknown } | undefined)?.body ?? ''
      ).trim();
      if (!body) {
        res.status(400).json({ error: 'Message body is required' });
        return;
      }

      await client.query('BEGIN');

      const { rows: convRows } = await client.query<{ id: string }>(
        `
        SELECT id
        FROM conversations
        WHERE id = $1
          AND status = 'active'
          AND (sponsor_user_id = $2 OR promoter_user_id = $2)
        FOR UPDATE
        `,
        [req.params.id, userId]
      );

      if (!convRows[0]) {
        await client.query('ROLLBACK');
        res.status(404).json({ error: 'Conversation not found' });
        return;
      }

      const { rows } = await client.query(
        `
        INSERT INTO messages (conversation_id, sender_id, body)
        VALUES ($1, $2, $3)
        RETURNING *
        `,
        [req.params.id, userId, body]
      );

      await client.query(
        `UPDATE conversations SET last_message_at = NOW() WHERE id = $1`,
        [req.params.id]
      );

      await client.query('COMMIT');
      res.status(201).json(rows[0]);
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error(
        '[marketplaceChat] POST /conversations/:id/messages error:',
        error
      );
      res.status(500).json({ error: 'Failed to send message' });
    } finally {
      client.release();
    }
  }
);

export default router;
