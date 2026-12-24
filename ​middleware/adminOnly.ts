import type { Request, Response, NextFunction } from 'express';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    role?: string;
    is_admin?: boolean;
  };
}

export function adminOnly(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const adminHeaderKey = req.header('x-admin-key');
  const configuredAdminKey = process.env.ADMIN_API_KEY;

  if (configuredAdminKey && adminHeaderKey && adminHeaderKey === configuredAdminKey) {
    next();
    return;
  }

  const user = req.user;
  const isAdmin =
    Boolean(user?.is_admin) ||
    user?.role === 'admin' ||
    user?.role === 'super_admin';

  if (!user || !isAdmin) {
    res.status(403).json({
      error: 'Forbidden',
      message: 'صلاحيات الإدارة مطلوبة للوصول إلى هذا المسار',
    });
    return;
  }

  next();
}
