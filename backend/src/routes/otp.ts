import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { pool } from '../db';
import { authGuard } from '../middleware/authGuard';

export const otpRouter = Router();

const OTP_SECRET = process.env.OTP_SECRET || 'dev-otp-secret';
const TTL_MINUTES = Number(process.env.OTP_TTL_MINUTES || 10);
const MAX_ATTEMPTS = Number(process.env.OTP_MAX_ATTEMPTS || 5);

function generateOtpCode(): string {
  return crypto.randomInt(100000, 999999).toString();
}

function hashOtp(channel: string, target: string, code: string): string {
  return crypto
    .createHmac('sha256', OTP_SECRET)
    .update(`${channel}:${target}:${code}`)
    .digest('hex');
}

async function sendOtpByChannel(
  channel: 'email' | 'phone',
  target: string,
  code: string
): Promise<void> {
  if (channel === 'email') {
    console.log(`[OTP EMAIL] to=${target} code=${code}`);
    return;
  }
  console.log(`[OTP SMS] to=${target} code=${code}`);
}

otpRouter.post('/send', authGuard, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const channel = req.body?.channel as 'email' | 'phone';
    const rawTarget = String(req.body?.target || '').trim();

    if (!userId || !['email', 'phone'].includes(channel) || !rawTarget) {
      return res.status(400).json({ error: 'channel و target مطلوبان' });
    }

    const target = channel === 'email' ? rawTarget.toLowerCase() : rawTarget;

    const recent = await pool.query(
      `SELECT id FROM otp_verifications
       WHERE user_id = $1 AND channel = $2 AND target = $3
         AND consumed_at IS NULL
         AND created_at > NOW() - INTERVAL '60 seconds'
       LIMIT 1`,
      [userId, channel, target]
    );
    if (recent.rowCount && recent.rowCount > 0) {
      return res.status(429).json({ error: 'انتظر 60 ثانية قبل إعادة إرسال الرمز' });
    }

    const col = channel === 'email' ? 'email' : 'phone';
    const taken = await pool.query(
      `SELECT id FROM users WHERE ${col} = $1 AND id <> $2 LIMIT 1`,
      [target, userId]
    );
    if (taken.rowCount && taken.rowCount > 0) {
      return res.status(409).json({ error: 'هذا الحساب/الرقم مستخدم بالفعل' });
    }

    const code = generateOtpCode();
    const codeHash = hashOtp(channel, target, code);
    const expiresAt = new Date(Date.now() + TTL_MINUTES * 60 * 1000);

    await pool.query(
      `INSERT INTO otp_verifications (user_id, channel, target, code_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, channel, target, codeHash, expiresAt]
    );

    await sendOtpByChannel(channel, target, code);

    return res.json({ ok: true, expiresInSeconds: TTL_MINUTES * 60 });
  } catch (err) {
    console.error('OTP send error:', err);
    return res.status(500).json({ error: 'تعذر إرسال رمز التحقق' });
  }
});

otpRouter.post('/verify', authGuard, async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const userId = (req as any).user?.id;
    const channel = req.body?.channel as 'email' | 'phone';
    const rawTarget = String(req.body?.target || '').trim();
    const code = String(req.body?.code || '').trim();

    if (!userId || !['email', 'phone'].includes(channel) || !rawTarget || !code) {
      return res.status(400).json({ error: 'جميع الحقول مطلوبة' });
    }

    const target = channel === 'email' ? rawTarget.toLowerCase() : rawTarget;

    await client.query('BEGIN');

    const { rows } = await client.query(
      `SELECT * FROM otp_verifications
       WHERE user_id = $1 AND channel = $2 AND target = $3
         AND consumed_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [userId, channel, target]
    );

    const record = rows[0];
    if (!record) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'لا يوجد طلب تحقق نشط' });
    }

    if (new Date(record.expires_at) < new Date()) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'انتهت صلاحية الرمز' });
    }

    if (record.attempts >= MAX_ATTEMPTS) {
      await client.query('ROLLBACK');
      return res.status(429).json({ error: 'تجاوزت الحد الأقصى للمحاولات' });
    }

    const expectedHash = hashOtp(channel, target, code);
    const isValid = crypto.timingSafeEqual(
      Buffer.from(record.code_hash, 'hex'),
      Buffer.from(expectedHash, 'hex')
    );

    if (!isValid) {
      await client.query(
        `UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = $1`,
        [record.id]
      );
      await client.query('COMMIT');
      return res.status(400).json({ error: 'رمز التحقق غير صحيح' });
    }

    await client.query(
      `UPDATE otp_verifications SET consumed_at = NOW() WHERE id = $1`,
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

    await client.query('COMMIT');
    return res.json({ ok: true, channel, verified: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('OTP verify error:', err);
    return res.status(500).json({ error: 'تعذر تأكيد الرمز' });
  } finally {
    client.release();
  }
});
