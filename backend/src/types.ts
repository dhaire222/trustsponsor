export type UserRole = 'promoter' | 'organization' | 'admin' | 'super_admin';

export type VerificationStatus =
  | 'pending'
  | 'action_required'
  | 'verified'
  | 'rejected'
  | 'suspended';

export type AuditAction = 'doc_viewed' | 'status_changed' | 'note_added';

export type AuditEntityType = 'verification_request' | 'verification_document';

export interface AuthUser {
  id: string;
  role: UserRole;
  isActive: boolean;
  verificationStatus: VerificationStatus;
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
