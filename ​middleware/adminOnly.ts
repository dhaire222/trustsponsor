import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { AuthUser, UserRole } from '../backend/src/types';

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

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
  const adminHeaderKey = req.header('x-admin-key');
  if (matchesSecretKey(adminHeaderKey, process.env.ADMIN_API_KEY)) {
    next();
    return;
  }

  const user = req.user;
  if (!user) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'تسجيل الدخول مطلوب للوصول إلى هذا المسار',
    });
    return;
  }

  if (user.isActive === false) {
    res.status(403).json({
      error: 'Forbidden',
      message: 'الحساب موقوف ولا يملك صلاحية الوصول',
    });
    return;
  }

  const isAdmin =
    Boolean(user.is_admin) || (user.role ? ADMIN_ROLES.has(user.role) : false);

  if (!isAdmin) {
    res.status(403).json({
      error: 'Forbidden',
      message: 'صلاحيات الإدارة مطلوبة للوصول إلى هذا المسار',
    });
    return;
  }

  next();
}
