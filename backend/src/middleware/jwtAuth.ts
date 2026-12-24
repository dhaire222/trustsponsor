import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { AuthUser, UserRole, VerificationStatus } from '../types';

interface JwtHeader {
  alg?: string;
  typ?: string;
}

interface JwtClaims {
  sub?: string;
  id?: string;
  email?: string;
  role?: UserRole;
  is_admin?: boolean;
  isActive?: boolean;
  verificationStatus?: VerificationStatus;
  exp?: number;
  nbf?: number;
}

function decodeBase64Url(segment: string): string {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const paddingLength = (4 - (normalized.length % 4)) % 4;
  const padded = normalized.padEnd(normalized.length + paddingLength, '=');
  return Buffer.from(padded, 'base64').toString('utf8');
}

function signHs256(signingInput: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64url');
}

export function verifyJwtToken(token: string, secret: string): AuthUser | null {
  if (!token || !secret) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) {
    return null;
  }

  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = signHs256(signingInput, secret);

  const actualBuf = Buffer.from(signatureB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  if (actualBuf.length !== expectedBuf.length) {
    return null;
  }

  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return null;
  }

  try {
    const header = JSON.parse(decodeBase64Url(headerB64)) as JwtHeader;
    if (header.alg !== 'HS256') {
      return null;
    }

    const claims = JSON.parse(decodeBase64Url(payloadB64)) as JwtClaims;
    const nowSeconds = Math.floor(Date.now() / 1000);

    if (typeof claims.nbf === 'number' && nowSeconds < claims.nbf) {
      return null;
    }

    if (typeof claims.exp === 'number' && nowSeconds >= claims.exp) {
      return null;
    }

    const userId = claims.sub ?? claims.id;
    if (!userId) {
      return null;
    }

    const role = claims.role;
    const isAdmin =
      Boolean(claims.is_admin) ||
      role === 'admin' ||
      role === 'super_admin';

    return {
      id: userId,
      email: claims.email,
      role,
      is_admin: isAdmin,
      isActive: claims.isActive ?? true,
      verificationStatus: claims.verificationStatus ?? 'pending',
    };
  } catch {
    return null;
  }
}

export function jwtAuthMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const authHeader = req.header('authorization') ?? req.header('Authorization');
  const secret = process.env.JWT_SECRET;

  if (authHeader?.startsWith('Bearer ') && secret) {
    const token = authHeader.slice(7).trim();
    const verifiedUser = verifyJwtToken(token, secret);
    if (verifiedUser) {
      (req as Request & { user?: AuthUser }).user = verifiedUser;
    }
  }

  next();
}
