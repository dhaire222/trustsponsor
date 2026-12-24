import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiRequest } from '../api/client';
import type { UserProfile } from '../types';

interface ProfileEditScreenProps {
  token: string;
  profile: UserProfile | null;
  onProfileRefresh: () => Promise<void>;
  onGoVerify: () => void;
}

export function ProfileEditScreen({
  token,
  profile,
  onProfileRefresh,
  onGoVerify,
}: ProfileEditScreenProps) {
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [sportOrNiche, setSportOrNiche] = useState(profile?.sport_or_niche ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    setDisplayName(profile?.display_name ?? '');
    setBio(profile?.bio ?? '');
    setPhone(profile?.phone ?? '');
    setCity(profile?.city ?? '');
    setSportOrNiche(profile?.sport_or_niche ?? '');
  }, [profile]);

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
        body: JSON.stringify({
          display_name: displayName.trim(),
          bio: bio.trim(),
          phone: phone.trim(),
          city: city.trim(),
          sport_or_niche: sportOrNiche.trim(),
        }),
      });
      await onProfileRefresh();
      setSavedMsg('تم حفظ بيانات الملف الشخصي بنجاح.');
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'تعذر حفظ بيانات الملف الشخصي.';
      setError(message || 'تعذر حفظ بيانات الملف الشخصي.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.heading}>تعديل الملف الشخصي</Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{profile?.kyc_status || 'pending'}</Text>
        </View>
      </View>
      <Text style={styles.sub}>
        حدّث معلوماتك الأساسية لتظهر بشكل واضح للرعاة والعلامات التجارية.
      </Text>

      <View style={styles.card}>
        <Text style={styles.label}>الاسم المعروض</Text>
        <TextInput
          style={styles.input}
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="مثال: ضياء / TrustSponsor"
          placeholderTextColor="#64748b"
        />

        <Text style={styles.label}>التخصص / الرياضة</Text>
        <TextInput
          style={styles.input}
          value={sportOrNiche}
          onChangeText={setSportOrNiche}
          placeholder="مثال: ألعاب القوى 100م / 400م"
          placeholderTextColor="#64748b"
        />

        <Text style={styles.label}>المدينة</Text>
        <TextInput
          style={styles.input}
          value={city}
          onChangeText={setCity}
          placeholder="مثال: قسنطينة"
          placeholderTextColor="#64748b"
        />

        <Text style={styles.label}>رقم الهاتف</Text>
        <TextInput
          style={styles.input}
          value={phone}
          onChangeText={setPhone}
          placeholder="+213..."
          placeholderTextColor="#64748b"
          keyboardType="phone-pad"
        />

        <Text style={styles.label}>نبذة تعريفية</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={bio}
          onChangeText={setBio}
          placeholder="اكتب نبذة مختصرة عن إنجازاتك أو نشاطك..."
          placeholderTextColor="#64748b"
          multiline
          numberOfLines={4}
        />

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
            <Text style={styles.primaryText}>حفظ التغييرات</Text>
          )}
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.secondaryBtn} onPress={onGoVerify}>
        <Text style={styles.secondaryText}>الانتقال إلى التحقق OTP / KYC</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, backgroundColor: '#070d16', flexGrow: 1 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heading: { color: '#f8fafc', fontSize: 20, fontWeight: '700' },
  badge: {
    backgroundColor: '#102422',
    borderWidth: 1,
    borderColor: '#10b981',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: { color: '#10b981', fontSize: 12, fontWeight: '700' },
  sub: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
  card: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#24344d',
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  label: { color: '#cbd5e1', fontSize: 12, fontWeight: '700' },
  input: {
    backgroundColor: '#070d16',
    borderWidth: 1,
    borderColor: '#24344d',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#f8fafc',
    fontSize: 14,
  },
  textArea: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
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
  secondaryBtn: {
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#24344d',
    backgroundColor: '#0b1322',
    alignItems: 'center',
  },
  secondaryText: { color: '#e2e8f0', fontSize: 13, fontWeight: '600' },
  disabled: { opacity: 0.6 },
});
