import { Request, Response, NextFunction } from 'express';
import { AuthUser, UserRole, VerificationStatus } from '../types';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.user;
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!allowedRoles.includes(user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient role' });
    }
    return next();
  };
}

export function requireVerified(allowedStatuses: VerificationStatus[] = ['verified']) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    if (!allowedStatuses.includes(user.verificationStatus)) {
      return res.status(403).json({ error: 'Account is not verified for this action' });
    }
    return next();
  };
}
