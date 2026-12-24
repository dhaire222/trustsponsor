import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { pool } from '../db';
import { requireRoles } from '../middleware/authGuard';
import type { AuthenticatedRequest } from '../types';

const router = Router();

async function writeAuditLog(params: {
  actorUserId: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId: string;
  newValue?: unknown;
  ipAddress?: string | null;
}): Promise<void> {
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
    VALUES ($1, $2, $3, $4, $5, NULL, $6::jsonb, NULL, $7)
    `,
    [
      params.actorUserId,
      params.actorRole ?? 'organization',
      params.action,
      params.entityType,
      params.entityId,
      params.newValue !== undefined ? JSON.stringify(params.newValue) : null,
      params.ipAddress ?? null,
    ]
  );
}

// GET /api/marketplace/offers
router.get(
  '/offers',
  async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { rows } = await pool.query(
        `
        SELECT o.*, u.display_name AS organization_name
        FROM sponsorship_offers o
        JOIN users u ON u.id = o.organization_id
        WHERE o.status = 'open'
        ORDER BY o.created_at DESC
        `
      );
      res.json({ offers: rows });
    } catch (error) {
      console.error('[marketplace] GET /offers error:', error);
      res.status(500).json({ error: 'Failed to fetch offers' });
    }
  }
);

// POST /api/marketplace/offers
router.post(
  '/offers',
  requireRoles('organization', 'admin'),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const actor = req.user;
      if (!actor?.id) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const {
        title,
        sport,
        region,
        budgetAmount,
        currency = 'USD',
      } = (req.body ?? {}) as {
        title?: string;
        sport?: string;
        region?: string;
        budgetAmount?: number;
        currency?: string;
      };

      const trimmedTitle = typeof title === 'string' ? title.trim() : '';
      const trimmedSport = typeof sport === 'string' ? sport.trim() : '';
      const trimmedRegion = typeof region === 'string' ? region.trim() : '';
      const normalizedCurrency =
        typeof currency === 'string' && currency.trim()
          ? currency.trim().toUpperCase()
          : 'USD';

      if (
        !trimmedTitle ||
        !trimmedSport ||
        !trimmedRegion ||
        typeof budgetAmount !== 'number' ||
        !Number.isFinite(budgetAmount) ||
        budgetAmount <= 0
      ) {
        res.status(400).json({ error: 'Missing offer fields' });
        return;
      }

      const { rows } = await pool.query(
        `
        INSERT INTO sponsorship_offers (
          organization_id,
          title,
          sport,
          region,
          budget_amount,
          currency
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
        `,
        [
          actor.id,
          trimmedTitle,
          trimmedSport,
          trimmedRegion,
          budgetAmount,
          normalizedCurrency,
        ]
      );

      const offer = rows[0];

      await writeAuditLog({
        actorUserId: actor.id,
        actorRole: actor.role,
        action: 'offer_created',
        entityType: 'offer',
        entityId: String(offer.id),
        newValue: {
          title: trimmedTitle,
          budgetAmount,
          currency: normalizedCurrency,
        },
        ipAddress:
          req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
          req.ip ||
          null,
      });

      res.status(201).json({ offer });
    } catch (error) {
      console.error('[marketplace] POST /offers error:', error);
      res.status(500).json({ error: 'Failed to create offer' });
    }
  }
);

// POST /api/marketplace/offers/:offerId/apply
router.post(
  '/offers/:offerId/apply',
  requireRoles('promoter'),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const actor = req.user;
      if (!actor?.id) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const { pitch, proposedFee } = (req.body ?? {}) as {
        pitch?: string;
        proposedFee?: number;
      };

      const trimmedPitch = typeof pitch === 'string' ? pitch.trim() : '';
      if (
        !trimmedPitch ||
        typeof proposedFee !== 'number' ||
        !Number.isFinite(proposedFee) ||
        proposedFee <= 0
      ) {
        res.status(400).json({ error: 'pitch and proposedFee required' });
        return;
      }

      const offerRes = await pool.query<{ id: string; status: string }>(
        `SELECT id, status FROM sponsorship_offers WHERE id = $1 LIMIT 1`,
        [req.params.offerId]
      );
      if (offerRes.rows.length === 0) {
        res.status(404).json({ error: 'Offer not found' });
        return;
      }
      if (offerRes.rows[0].status !== 'open') {
        res.status(409).json({ error: 'Offer is not open for applications' });
        return;
      }

      const { rows } = await pool.query(
        `
        INSERT INTO applications (offer_id, promoter_id, pitch, proposed_fee)
        VALUES ($1, $2, $3, $4)
        RETURNING *
        `,
        [req.params.offerId, actor.id, trimmedPitch, proposedFee]
      );

      res.status(201).json({ application: rows[0] });
    } catch (error) {
      console.error('[marketplace] POST /offers/:offerId/apply error:', error);
      res.status(500).json({ error: 'Failed to submit application' });
    }
  }
);

// GET /api/marketplace/contracts
router.get(
  '/contracts',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const actor = req.user;
      if (!actor?.id) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const { rows } = await pool.query(
        `
        SELECT *
        FROM contracts
        WHERE organization_id = $1 OR promoter_id = $1
        ORDER BY created_at DESC
        `,
        [actor.id]
      );

      res.json({ contracts: rows });
    } catch (error) {
      console.error('[marketplace] GET /contracts error:', error);
      res.status(500).json({ error: 'Failed to fetch contracts' });
    }
  }
);

async function isContractParticipant(
  contractId: string,
  userId: string
): Promise<boolean> {
  const { rows } = await pool.query<{ exists: boolean }>(
    `
    SELECT EXISTS(
      SELECT 1
      FROM contracts
      WHERE id = $1 AND (organization_id = $2 OR promoter_id = $2)
    ) AS exists
    `,
    [contractId, userId]
  );
  return Boolean(rows[0]?.exists);
}

// GET /api/marketplace/contracts/:contractId/messages
router.get(
  '/contracts/:contractId/messages',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const actor = req.user;
      if (!actor?.id) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const allowed = await isContractParticipant(
        req.params.contractId,
        actor.id
      );
      if (!allowed) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      const { rows } = await pool.query(
        `
        SELECT *
        FROM messages
        WHERE contract_id = $1
        ORDER BY created_at ASC
        `,
        [req.params.contractId]
      );

      res.json({ messages: rows });
    } catch (error) {
      console.error(
        '[marketplace] GET /contracts/:contractId/messages error:',
        error
      );
      res.status(500).json({ error: 'Failed to fetch messages' });
    }
  }
);

// POST /api/marketplace/contracts/:contractId/messages
router.post(
  '/contracts/:contractId/messages',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const actor = req.user;
      if (!actor?.id) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const { body } = (req.body ?? {}) as { body?: string };
      const trimmedBody = typeof body === 'string' ? body.trim() : '';
      if (!trimmedBody) {
        res.status(400).json({ error: 'Message body required' });
        return;
      }

      const allowed = await isContractParticipant(
        req.params.contractId,
        actor.id
      );
      if (!allowed) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      const msgId = crypto.randomUUID();
      const { rows } = await pool.query(
        `
        INSERT INTO messages (id, contract_id, sender_id, body)
        VALUES ($1, $2, $3, $4)
        RETURNING *
        `,
        [msgId, req.params.contractId, actor.id, trimmedBody]
      );

      res.status(201).json({ message: rows[0] });
    } catch (error) {
      console.error(
        '[marketplace] POST /contracts/:contractId/messages error:',
        error
      );
      res.status(500).json({ error: 'Failed to send message' });
    }
  }
);

export default router;
