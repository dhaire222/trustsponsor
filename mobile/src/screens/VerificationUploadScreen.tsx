import React, { useState } from 'react';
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

interface VerificationUploadScreenProps {
  token: string;
  profile: UserProfile | null;
  onProfileRefresh: () => Promise<void>;
  onGoOtp: () => void;
}

type DocType = 'id_card' | 'commercial_register' | 'club_license';

const DOC_TYPES: { key: DocType; label: string }[] = [
  { key: 'id_card', label: 'بطاقة هوية / جواز' },
  { key: 'commercial_register', label: 'سجل تجاري / مقاول ذاتي' },
  { key: 'club_license', label: 'ترخيص نادٍ / اتحاد' },
];

export function VerificationUploadScreen({
  token,
  profile,
  onProfileRefresh,
  onGoOtp,
}: VerificationUploadScreenProps) {
  const [docType, setDocType] = useState<DocType>('id_card');
  const [documentRef, setDocumentRef] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submittedMsg, setSubmittedMsg] = useState('');

  const handleSubmit = async () => {
    if (!documentRef.trim()) {
      setError('أدخل رابط الوثيقة أو معرّف الرفع قبل الإرسال');
      return;
    }
    try {
      setLoading(true);
      setError('');
      setSubmittedMsg('');
      await apiRequest('/api/marketplace/kyc/documents', token, {
        method: 'POST',
        body: JSON.stringify({
          document_type: docType,
          document_ref: documentRef.trim(),
          notes: notes.trim() || undefined,
        }),
      });
      await onProfileRefresh();
      setSubmittedMsg('تم رفع الوثيقة بنجاح وهي قيد المراجعة');
      setDocumentRef('');
      setNotes('');
    } catch (e: any) {
      setError(e?.message || 'تعذر رفع وثيقة التحقق');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <KycGateBanner status={profile?.kyc_status} onPressVerify={onGoOtp} />

      <Text style={styles.heading}>رفع وثائق التحقق (KYC)</Text>
      <Text style={styles.sub}>
        أرسل إثبات الهوية أو الصفة القانونية لتفعيل المحادثات المباشرة وعقود الرعاية.
      </Text>

      <View style={styles.chipsRow}>
        {DOC_TYPES.map((item) => {
          const active = docType === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setDocType(item.key)}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TextInput
        style={styles.input}
        value={documentRef}
        onChangeText={setDocumentRef}
        placeholder="رابط الملف المرفوع أو معرّف الوثيقة"
        placeholderTextColor="#64748b"
        autoCapitalize="none"
      />

      <TextInput
        style={[styles.input, styles.multiline]}
        value={notes}
        onChangeText={setNotes}
        placeholder="ملاحظات إضافية (اختياري)"
        placeholderTextColor="#64748b"
        multiline
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {submittedMsg ? <Text style={styles.success}>{submittedMsg}</Text> : null}

      <TouchableOpacity
        style={styles.primaryBtn}
        onPress={handleSubmit}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#04120c" />
        ) : (
          <Text style={styles.primaryText}>إرسال الوثيقة للمراجعة</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity style={styles.secondaryBtn} onPress={onGoOtp}>
        <Text style={styles.secondaryText}>العودة إلى تأكيد رمز OTP</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  heading: { color: '#f8fafc', fontSize: 20, fontWeight: '700' },
  sub: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#24344d',
  },
  chipActive: {
    borderColor: '#10b981',
    backgroundColor: '#102422',
  },
  chipText: { color: '#cbd5e1', fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#10b981' },
  input: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#24344d',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#f8fafc',
  },
  multiline: { minHeight: 84, textAlignVertical: 'top' },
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
