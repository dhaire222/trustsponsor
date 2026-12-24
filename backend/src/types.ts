import type { Pool } from 'pg';
import type { Request } from 'express';

export type UserRole =
  | 'promoter'
  | 'organization'
  | 'sponsor'
  | 'admin'
  | 'super_admin';

export type VerificationStatus =
  | 'unverified'
  | 'pending'
  | 'action_required'
  | 'verified'
  | 'rejected'
  | 'suspended';

export type AuditAction =
  | 'doc_viewed'
  | 'doc_uploaded'
  | 'status_changed'
  | 'note_added'
  | 'profile.updated'
  | 'otp.requested'
  | 'otp.sent'
  | 'otp.failed'
  | 'otp.verified'
  | (string & {});

export type AuditEntityType =
  | 'verification_request'
  | 'verification_document'
  | 'user_profile'
  | 'otp_verification'
  | 'otp_challenge'
  | (string & {});

export interface AuthUser {
  id: string;
  email?: string;
  role?: UserRole;
  is_admin?: boolean;
  isActive?: boolean;
  verificationStatus?: VerificationStatus;
}

export interface AuditEntry {
  actorUserId: string;
  actorRole: UserRole;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  oldValue?: Record<string, unknown>;
  newValue?: Record<string, unknown>;
  reason?: string;
  ipAddress?: string;
}

export interface AuthenticatedRequest extends Request {
  db?: Pool;
  user?: AuthUser;
}

export interface ApiErrorResponse {
  error: string;
  message?: string;
  details?: unknown;
}
