import crypto from 'crypto';
import type { Response, NextFunction } from 'express';
import type {
  AuthenticatedRequest,
  UserRole,
  VerificationStatus,
} from '../types';

interface JwtPayload {
  sub?: string;
  id?: string;
  email?: string;
  role?: UserRole;
  is_admin?: boolean;
  isActive?: boolean;
  verificationStatus?: VerificationStatus;
  exp?: number;
}

function decodeJwtHs256(token: string, secret: string): JwtPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  const data = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const headerJson = Buffer.from(headerB64, 'base64url').toString('utf8');
    const header = JSON.parse(headerJson) as { alg?: string };
    if (header.alg !== 'HS256') return null;

    const payloadJson = Buffer.from(payloadB64, 'base64url').toString('utf8');
    const payload = JSON.parse(payloadJson) as JwtPayload;

    if (
      typeof payload.exp === 'number' &&
      Math.floor(Date.now() / 1000) >= payload.exp
    ) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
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

  // وضع التطوير فقط (يُمنع في الإنتاج)
  if (process.env.NODE_ENV !== 'production' && token.startsWith('dev:')) {
    const [, userId = 'dev-user', rawRole = 'promoter'] = token.split(':');
    const role = rawRole as UserRole;
    req.user = {
      id: userId,
      role,
      is_admin: role === 'admin' || role === 'super_admin',
      isActive: true,
      verificationStatus: 'verified',
    };
    next();
    return;
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'إعداد JWT_SECRET مطلوب للتحقق من الجلسة',
    });
    return;
  }

  const payload = decodeJwtHs256(token, jwtSecret);
  const userId = payload?.sub || payload?.id;

  if (!payload || !userId) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'رمز الدخول غير صالح أو منتهي الصلاحية',
    });
    return;
  }

  const role = payload.role;
  req.user = {
    id: userId,
    email: payload.email,
    role,
    is_admin:
      Boolean(payload.is_admin) ||
      role === 'admin' ||
      role === 'super_admin',
    isActive: payload.isActive ?? true,
    verificationStatus: payload.verificationStatus ?? 'pending',
  };

  next();
}
