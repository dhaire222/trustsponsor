import type { NextFunction, Request, Response } from 'express';
import type { AuthUser, UserRole, VerificationStatus } from '../types';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function authGuard(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const user = req.user;

  if (!user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  if (user.isActive === false) {
    res.status(403).json({ error: 'Forbidden: account is inactive' });
    return;
  }

  next();
}

export function requireRoles(...allowedRoles: UserRole[]) {
  const allowedSet = new Set<UserRole>(allowedRoles);

  return (req: Request, res: Response, next: NextFunction): void => {
    const user = req.user;

    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    if (user.isActive === false) {
      res.status(403).json({ error: 'Forbidden: account is inactive' });
      return;
    }

    const hasRole = Boolean(user.role && allowedSet.has(user.role));
    const hasAdminBypass =
      Boolean(user.is_admin) &&
      (allowedSet.has('admin') || allowedSet.has('super_admin'));

    if (!hasRole && !hasAdminBypass) {
      res.status(403).json({ error: 'Forbidden: insufficient role' });
      return;
    }

    next();
  };
}

export function requireVerified(
  allowedStatuses: VerificationStatus[] = ['verified']
) {
  const allowedSet = new Set<VerificationStatus>(allowedStatuses);

  return (req: Request, res: Response, next: NextFunction): void => {
    const user = req.user;

    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    if (user.isActive === false) {
      res.status(403).json({ error: 'Forbidden: account is inactive' });
      return;
    }

    const status: VerificationStatus = user.verificationStatus ?? 'pending';

    if (!allowedSet.has(status)) {
      res
        .status(403)
        .json({ error: 'Account is not verified for this action' });
      return;
    }

    next();
  };
}
