import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { apiRequest } from '../api/client';
import { KycGateBanner } from '../components/KycGateBanner';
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
  const [sport, setSport] = useState(profile?.sport ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name ?? '');
      setBio(profile.bio ?? '');
      setSport(profile.sport ?? '');
      setCity(profile.city ?? '');
    }
  }, [profile]);

  const handleSave = async () => {
    if (!displayName.trim()) {
      setError('أدخل الاسم الظاهر قبل الحفظ');
      return;
    }
    try {
      setSaving(true);
      setError('');
      setSavedMsg('');
      await apiRequest('/api/marketplace/profile/me', token, {
        method: 'PATCH',
        body: JSON.stringify({
          display_name: displayName.trim(),
          bio: bio.trim(),
          sport: sport.trim(),
          city: city.trim(),
        }),
      });
      await onProfileRefresh();
      setSavedMsg('تم حفظ بيانات الملف الشخصي بنجاح');
    } catch (e: any) {
      setError(e?.message || 'تعذر حفظ الملف الشخصي');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <KycGateBanner status={profile?.kyc_status} onPressVerify={onGoVerify} />

      <Text style={styles.heading}>تعديل الملف الشخصي</Text>
      <Text style={styles.sub}>
        حدّث معلوماتك الأساسية لتظهر بوضوح للرعاة أو الفرق والرياضيين في السوق.
      </Text>

      <TextInput
        style={styles.input}
        value={displayName}
        onChangeText={setDisplayName}
        placeholder="الاسم الظاهر أو اسم العلامة"
        placeholderTextColor="#64748b"
      />

      <TextInput
        style={styles.input}
        value={sport}
        onChangeText={setSport}
        placeholder="التخصص أو المجال (مثال: ألعاب القوى / كرة القدم)"
        placeholderTextColor="#64748b"
      />

      <TextInput
        style={styles.input}
        value={city}
        onChangeText={setCity}
        placeholder="المدينة أو البلد"
        placeholderTextColor="#64748b"
      />

      <TextInput
        style={[styles.input, styles.multiline]}
        value={bio}
        onChangeText={setBio}
        placeholder="نبذة مختصرة عن الإنجازات أو أهداف الرعاية"
        placeholderTextColor="#64748b"
        multiline
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {savedMsg ? <Text style={styles.success}>{savedMsg}</Text> : null}

      <TouchableOpacity
        style={styles.primaryBtn}
        onPress={handleSave}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color="#04120c" />
        ) : (
          <Text style={styles.primaryText}>حفظ التعديلات</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity style={styles.secondaryBtn} onPress={onGoVerify}>
        <Text style={styles.secondaryText}>إتمام التحقق OTP / KYC</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  heading: { color: '#f8fafc', fontSize: 20, fontWeight: '700' },
  sub: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
  input: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#24344d',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#f8fafc',
  },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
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
    backgroundColor: '#0f172a',
    alignItems: 'center',
  },
  secondaryText: { color: '#e2e8f0', fontSize: 13, fontWeight: '600' },
});
