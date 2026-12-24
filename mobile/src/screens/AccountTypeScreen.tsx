import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiRequest } from '../api/client';
import type { AccountType, UserProfile } from '../types';

interface AccountTypeScreenProps {
  token: string;
  profile: UserProfile | null;
  onProfileRefresh: () => Promise<void>;
  onNext: (nextRoute: 'otp_kyc' | 'profile_edit') => void;
}

const OPTIONS: {
  key: AccountType;
  title: string;
  subtitle: string;
  roleBadge: string;
}[] = [
  {
    key: 'company',
    title: 'شركة / راعٍ',
    subtitle: 'البحث عن رياضيين أو فرق لرعايتها وإدارة العقود والمدفوعات.',
    roleBadge: 'Sponsor',
  },
  {
    key: 'athlete',
    title: 'رياضي فردي',
    subtitle: 'عرض الإنجازات والأرقام واستقبال عروض الرعاية المباشرة.',
    roleBadge: 'Promoter',
  },
  {
    key: 'team',
    title: 'فريق / نادي رياضي',
    subtitle: 'إدارة ملف الفريق، التشكيلة، وحملات الرعاية الجماعية.',
    roleBadge: 'Promoter',
  },
  {
    key: 'individual',
    title: 'فرد / صانع محتوى',
    subtitle: 'الترويج الشخصي والتعاون الإعلاني مع العلامات التجارية.',
    roleBadge: 'Promoter',
  },
];

export function AccountTypeScreen({
  token,
  profile,
  onProfileRefresh,
  onNext,
}: AccountTypeScreenProps) {
  const [selected, setSelected] = useState<AccountType>(
    profile?.account_type ?? 'individual'
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const handleSave = async () => {
    setError('');
    setSavedMsg('');
    if (!token) {
      setError('يرجى إدخال رمز الدخول (Bearer Token) أولاً من الشريط العلوي.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/api/marketplace/profile/me', token, {
        method: 'PATCH',
        body: JSON.stringify({ account_type: selected }),
      });
      await onProfileRefresh();
      setSavedMsg('تم حفظ نوع الحساب بنجاح');
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'تعذر حفظ نوع الحساب';
      setError(message || 'تعذر حفظ نوع الحساب');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>اختر نوع الحساب</Text>
      <Text style={styles.sub}>
        يتحكم نوع الحساب في واجهة السوق والصلاحيات المتاحة لك في TrustSponsor.
      </Text>

      {OPTIONS.map((opt) => {
        const active = selected === opt.key;
        return (
          <TouchableOpacity
            key={opt.key}
            style={[styles.card, active && styles.cardActive]}
            onPress={() => setSelected(opt.key)}
          >
            <View style={styles.cardTop}>
              <Text style={styles.title}>{opt.title}</Text>
              <Text style={[styles.badge, active && styles.badgeActive]}>
                {opt.roleBadge}
              </Text>
            </View>
            <Text style={styles.desc}>{opt.subtitle}</Text>
          </TouchableOpacity>
        );
      })}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {savedMsg ? <Text style={styles.success}>{savedMsg}</Text> : null}

      <TouchableOpacity
        style={[styles.primaryBtn, saving && styles.disabled]}
        onPress={handleSave}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color="#04120c" />
        ) : (
          <Text style={styles.primaryText}>حفظ نوع الحساب</Text>
        )}
      </TouchableOpacity>

      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => onNext('profile_edit')}
        >
          <Text style={styles.secondaryText}>إكمال الملف الشخصي</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => onNext('otp_kyc')}
        >
          <Text style={styles.secondaryText}>التحقق OTP / KYC</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 12,
    backgroundColor: '#070d16',
    flexGrow: 1,
  },
  heading: { color: '#f8fafc', fontSize: 20, fontWeight: '700' },
  sub: { color: '#94a3b8', fontSize: 13, lineHeight: 19, marginBottom: 4 },
  card: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#24344d',
    gap: 6,
  },
  cardActive: {
    borderColor: '#10b981',
    backgroundColor: '#102422',
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { color: '#f1f5f9', fontSize: 16, fontWeight: '700' },
  badge: {
    color: '#94a3b8',
    fontSize: 11,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeActive: {
    color: '#10b981',
    borderColor: '#10b981',
  },
  desc: { color: '#cbd5e1', fontSize: 13, lineHeight: 18 },
  error: { color: '#ef4444', fontSize: 13 },
  success: { color: '#10b981', fontSize: 13 },
  primaryBtn: {
    backgroundColor: '#10b981',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryText: { color: '#04120c', fontSize: 15, fontWeight: '700' },
  actionsRow: { flexDirection: 'row', gap: 10 },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#24344d',
    backgroundColor: '#0f172a',
    alignItems: 'center',
  },
  secondaryText: { color: '#e2e8f0', fontSize: 13, fontWeight: '600' },
  disabled: { opacity: 0.6 },
});
