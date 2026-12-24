import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { pool } from '../db';
import { authGuard } from '../middleware/authGuard';
import type { AuthenticatedRequest } from '../types';

export const otpRouter = Router();

const OTP_SECRET = process.env.OTP_SECRET || 'dev-otp-secret';
const TTL_MINUTES = Number(process.env.OTP_TTL_MINUTES || 10);
const MAX_ATTEMPTS = Number(process.env.OTP_MAX_ATTEMPTS || 5);

type OtpChannel = 'email' | 'phone';

function generateOtpCode(): string {
  return crypto.randomInt(100000, 999999).toString();
}

function hashOtp(channel: string, target: string, code: string): string {
  return crypto
    .createHmac('sha256', OTP_SECRET)
    .update(`${channel}:${target}:${code}`)
    .digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function sendOtpByChannel(
  channel: OtpChannel,
  target: string,
  code: string
): Promise<void> {
  if (channel === 'email') {
    console.log(`[OTP EMAIL] to=${target} code=${code}`);
    return;
  }
  console.log(`[OTP SMS] to=${target} code=${code}`);
}

async function writeAuditLog(
  client: { query: (sql: string, params: unknown[]) => Promise<unknown> },
  params: {
    actorUserId: string;
    actorRole?: string;
    action: string;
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
    VALUES ($1, $2, $3, 'otp_verification', $4, NULL, $5::jsonb, NULL, $6)
    `,
    [
      params.actorUserId,
      params.actorRole ?? 'promoter',
      params.action,
      params.entityId,
      params.newValue !== undefined ? JSON.stringify(params.newValue) : null,
      params.ipAddress ?? null,
    ]
  );
}

// POST /auth/otp/send (مركّب في server.ts على /auth/otp)
otpRouter.post(
  '/send',
  authGuard,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const client = await pool.connect();

    try {
      const userId = req.user?.id;
      const channel = (req.body as { channel?: OtpChannel } | undefined)?.channel;
      const rawTarget = String(
        (req.body as { target?: unknown } | undefined)?.target ?? ''
      ).trim();

      if (
        !userId ||
        (channel !== 'email' && channel !== 'phone') ||
        !rawTarget
      ) {
        res.status(400).json({ error: 'channel و target مطلوبان' });
        return;
      }

      const target =
        channel === 'email'
          ? rawTarget.toLowerCase()
          : rawTarget.replace(/\s+/g, '');

      const recent = await pool.query<{ id: string }>(
        `
        SELECT id
        FROM otp_verifications
        WHERE user_id = $1
          AND channel = $2
          AND target = $3
          AND consumed_at IS NULL
          AND created_at > NOW() - INTERVAL '60 seconds'
        LIMIT 1
        `,
        [userId, channel, target]
      );

      if (recent.rowCount && recent.rowCount > 0) {
        res
          .status(429)
          .json({ error: 'انتظر 60 ثانية قبل إعادة إرسال الرمز' });
        return;
      }

      const col = channel === 'email' ? 'email' : 'phone';
      const taken = await pool.query<{ id: string }>(
        `SELECT id FROM users WHERE ${col} = $1 AND id <> $2 LIMIT 1`,
        [target, userId]
      );

      if (taken.rowCount && taken.rowCount > 0) {
        res
          .status(409)
          .json({ error: 'هذا الحساب/الرقم مستخدم بالفعل' });
        return;
      }

      const code = generateOtpCode();
      const codeHash = hashOtp(channel, target, code);
      const expiresAt = new Date(Date.now() + TTL_MINUTES * 60 * 1000);
      const ipAddress =
        req.header('x-forwarded-for')?.split(',')[0]?.trim() || req.ip || null;

      await client.query('BEGIN');

      const { rows } = await client.query<{ id: string }>(
        `
        INSERT INTO otp_verifications (user_id, channel, target, code_hash, expires_at)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id
        `,
        [userId, channel, target, codeHash, expiresAt.toISOString()]
      );

      await writeAuditLog(client, {
        actorUserId: userId,
        actorRole: req.user?.role,
        action: 'otp.sent',
        entityId: String(rows[0]?.id ?? userId),
        newValue: { channel },
        ipAddress,
      });

      await client.query('COMMIT');

      await sendOtpByChannel(channel, target, code);

      res.json({
        ok: true,
        expiresInSeconds: TTL_MINUTES * 60,
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('OTP send error:', err);
      res.status(500).json({ error: 'تعذر إرسال رمز التحقق' });
    } finally {
      client.release();
    }
  }
);

// POST /auth/otp/verify
otpRouter.post(
  '/verify',
  authGuard,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const client = await pool.connect();

    try {
      const userId = req.user?.id;
      const channel = (req.body as { channel?: OtpChannel } | undefined)?.channel;
      const rawTarget = String(
        (req.body as { target?: unknown } | undefined)?.target ?? ''
      ).trim();
      const code = String(
        (req.body as { code?: unknown } | undefined)?.code ?? ''
      ).trim();

      if (
        !userId ||
        (channel !== 'email' && channel !== 'phone') ||
        !rawTarget ||
        !/^\d{6}$/.test(code)
      ) {
        res.status(400).json({ error: 'جميع الحقول مطلوبة' });
        return;
      }

      const target =
        channel === 'email'
          ? rawTarget.toLowerCase()
          : rawTarget.replace(/\s+/g, '');
      const ipAddress =
        req.header('x-forwarded-for')?.split(',')[0]?.trim() || req.ip || null;

      await client.query('BEGIN');

      const { rows } = await client.query<{
        id: string;
        code_hash: string;
        attempts: number;
        expires_at: string;
      }>(
        `
        SELECT *
        FROM otp_verifications
        WHERE user_id = $1
          AND channel = $2
          AND target = $3
          AND consumed_at IS NULL
        ORDER BY created_at DESC
        LIMIT 1
        FOR UPDATE
        `,
        [userId, channel, target]
      );

      const record = rows[0];
      if (!record) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'لا يوجد طلب تحقق نشط' });
        return;
      }

      if (new Date(record.expires_at).getTime() <= Date.now()) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'انتهت صلاحية الرمز' });
        return;
      }

      if (record.attempts >= MAX_ATTEMPTS) {
        await client.query('ROLLBACK');
        res.status(429).json({ error: 'تجاوزت الحد الأقصى للمحاولات' });
        return;
      }

      const expectedHash = hashOtp(channel, target, code);
      const isValid = safeEqualHex(record.code_hash, expectedHash);

      if (!isValid) {
        await client.query(
          `UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = $1`,
          [record.id]
        );

        await writeAuditLog(client, {
          actorUserId: userId,
          actorRole: req.user?.role,
          action: 'otp.failed',
          entityId: String(record.id),
          newValue: { channel, attempts: record.attempts + 1 },
          ipAddress,
        });

        await client.query('COMMIT');
        res.status(400).json({ error: 'رمز التحقق غير صحيح' });
        return;
      }

      await client.query(
        `UPDATE otp_verifications SET consumed_at = NOW(), attempts = attempts + 1 WHERE id = $1`,
        [record.id]
      );

      if (channel === 'email') {
        await client.query(
          `UPDATE users SET email = $1, email_verified = TRUE WHERE id = $2`,
          [target, userId]
        );
      } else {
        await client.query(
          `UPDATE users SET phone = $1, phone_verified = TRUE WHERE id = $2`,
          [target, userId]
        );
      }

      await writeAuditLog(client, {
        actorUserId: userId,
        actorRole: req.user?.role,
        action: 'otp.verified',
        entityId: String(record.id),
        newValue: { channel },
        ipAddress,
      });

      await client.query('COMMIT');
      res.json({ ok: true, channel, verified: true });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('OTP verify error:', err);
      res.status(500).json({ error: 'تعذر تأكيد الرمز' });
    } finally {
      client.release();
    }
  }
);

export default otpRouter;

