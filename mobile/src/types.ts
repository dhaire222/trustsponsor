export type AccountType = 'company' | 'athlete' | 'team' | 'individual';

export type KycStatus =
  | 'unverified'
  | 'pending'
  | 'under_review'
  | 'verified'
  | 'approved'
  | 'rejected';

export interface UserProfile {
  id?: string;
  email?: string;
  display_name?: string;
  account_type?: AccountType;
  role?: string;
  kyc_status?: KycStatus | string;
  bio?: string;
  phone?: string;
  city?: string;
  sport_or_niche?: string;
}
