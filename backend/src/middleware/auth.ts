import crypto from 'crypto';
import type { Response, NextFunction } from 'express';
import type { AuthenticatedRequest } from './adminOnly';

interface JwtPayload {
  sub?: string;
  id?: string;
  role?: string;
  is_admin?: boolean;
  exp?: number;
}

function decodeJwtHs256(token: string, secret: string): JwtPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  const data = `${headerB64}.${payloadB64}`;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  const json = Buffer.from(payloadB64, 'base64url').toString('utf8');
  const payload = JSON.parse(json) as JwtPayload;

  if (payload.exp && Date.now() / 1000 > payload.exp) {
    return null;
  }

  return payload;
}

export async function authMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.header('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

  if (!token) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'رمز الدخول (Bearer Token) مطلوب',
    });
    return;
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (jwtSecret) {
    const payload = decodeJwtHs256(token, jwtSecret);
    const userId = payload?.sub || payload?.id;
    if (!payload || !userId) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'رمز الدخول غير صالح أو منتهي الصلاحية',
      });
      return;
    }

    req.user = {
      id: userId,
      role: payload.role || 'user',
      is_admin: Boolean(payload.is_admin) || payload.role === 'admin',
    };
    next();
    return;
  }

  // وضع التطوير فقط (يُمنع في الإنتاج)
  if (process.env.NODE_ENV !== 'production' && token.startsWith('dev:')) {
    const [, userId = 'dev-user', role = 'user'] = token.split(':');
    req.user = {
      id: userId,
      role,
      is_admin: role === 'admin' || role === 'super_admin',
    };
    next();
    return;
  }

  res.status(401).json({
    error: 'Unauthorized',
    message: 'إعداد JWT_SECRET مطلوب للتحقق من الجلسة',
  });
}
