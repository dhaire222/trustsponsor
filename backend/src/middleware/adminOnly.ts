import { Request, Response, NextFunction } from 'express';
import { AuthUser } from '../types';

const ALLOWED_ADMIN_ROLES = ['admin', 'super_admin'];

export function adminOnly(req: Request, res: Response, next: NextFunction) {
  const user = (req as Request & { user?: AuthUser }).user;

  if (!user) {
    return res.status(401).json({ error: 'غير مسجل الدخول' });
  }

  if (!user.role || !ALLOWED_ADMIN_ROLES.includes(user.role)) {
    return res.status(403).json({ error: 'هذا القسم مخصص للإدارة فقط' });
  }

  return next();
}
