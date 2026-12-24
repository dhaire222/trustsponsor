import crypto from 'node:crypto';
import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest, UserRole } from '../types';

const ADMIN_ROLES = new Set<UserRole>(['admin', 'super_admin']);

function matchesSecretKey(provided?: string, expected?: string): boolean {
  if (!provided || !expected) {
    return false;
  }

  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');

  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export function adminOnly(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const headerKey = req.header('x-admin-key');
  if (matchesSecretKey(headerKey, process.env.ADMIN_API_KEY)) {
    next();
    return;
  }

  const user = req.user;
  if (!user) {
    res.status(401).json({ error: 'غير مسجل الدخول' });
    return;
  }

  if (user.isActive === false) {
    res.status(403).json({ error: 'الحساب موقوف ولا يملك صلاحية الوصول' });
    return;
  }

  const hasAdminRole = Boolean(user.role && ADMIN_ROLES.has(user.role));
  const hasAdminFlag = Boolean(user.is_admin);

  if (!hasAdminRole && !hasAdminFlag) {
    res.status(403).json({ error: 'هذا القسم مخصص للإدارة فقط' });
    return;
  }

  next();
}
