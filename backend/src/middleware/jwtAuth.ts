import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { AuthUser } from '../types';

function base64UrlDecode(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').toString('utf8');
}

export function verifyJwtToken(token: string, secret: string): AuthUser | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, signatureB64] = parts;
  const data = `${headerB64}.${payloadB64}`;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const actualBuf = Buffer.from(signatureB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (actualBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(base64UrlDecode(payloadB64)) as AuthUser & { exp?: number };
    if (payload.exp && Date.now() / 1000 > payload.exp) return null;
    if (!payload.id || !payload.role) return null;
    return {
      id: payload.id,
      role: payload.role,
      isActive: Boolean(payload.isActive),
      verificationStatus: payload.verificationStatus ?? 'pending',
    };
  } catch {
    return null;
  }
}

export function jwtAuthMiddleware(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.header('authorization');
  const secret = process.env.JWT_SECRET;

  if (authHeader?.startsWith('Bearer ') && secret) {
    const token = authHeader.slice(7).trim();
    const user = verifyJwtToken(token, secret);
    req.user = user ?? undefined;
  }

  return next();
}
