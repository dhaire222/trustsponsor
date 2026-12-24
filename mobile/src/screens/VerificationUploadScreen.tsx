import React, { useState } from 'react';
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

interface VerificationUploadScreenProps {
  token: string;
  profile: UserProfile | null;
  onProfileRefresh?: () => Promise<void> | void;
  onDone?: () => void;
}

type DocType = 'national_id' | 'passport' | 'commercial_register';

const DOC_TYPES: { key: DocType; label: string }[] = [
  { key: 'national_id', label: 'بطاقة التعريف الوطنية' },
  { key: 'passport', label: 'جواز السفر' },
  { key: 'commercial_register', label: 'سجل تجاري / رخصة' },
];

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function VerificationUploadScreen({
  token,
  profile,
  onProfileRefresh,
  onDone,
}: VerificationUploadScreenProps) {
  const [docType, setDocType] = useState<DocType>('national_id');
  const [documentNumber, setDocumentNumber] = useState('');
  const [frontUrl, setFrontUrl] = useState('');
  const [backUrl, setBackUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleSubmit = async () => {
    setError('');
    setSuccessMsg('');

    if (!token) {
      setError('يرجى إدخال رمز الدخول (Bearer Token) أولاً من الشريط العلوي.');
      return;
    }

    const trimmedDocNumber = documentNumber.trim();
    const trimmedFrontUrl = frontUrl.trim();
    const trimmedBackUrl = backUrl.trim();

    if (!trimmedDocNumber || !trimmedFrontUrl) {
      setError('أدخل رقم الوثيقة ورابط الوجه الأمامي على الأقل.');
      return;
    }

    if (!isValidHttpUrl(trimmedFrontUrl)) {
      setError('أدخل رابطاً صحيحاً يبدأ بـ https:// للوجه الأمامي.');
      return;
    }

    if (trimmedBackUrl && !isValidHttpUrl(trimmedBackUrl)) {
      setError('أدخل رابطاً صحيحاً يبدأ بـ https:// للوجه الخلفي.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/api/marketplace/kyc/documents', token, {
        method: 'POST',
        body: JSON.stringify({
          doc_type: docType,
          document_number: trimmedDocNumber,
          front_url: trimmedFrontUrl,
          back_url: trimmedBackUrl || undefined,
          notes: notes.trim() || undefined,
        }),
      });
      if (onProfileRefresh) {
        await onProfileRefresh();
      }
      setSuccessMsg('تم رفع وثائق التحقق بنجاح وهي قيد المراجعة.');
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'تعذر رفع وثائق التحقق.';
      setError(message || 'تعذر رفع وثائق التحقق.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.heading}>رفع وثائق التحقق</Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{profile?.kyc_status || 'pending'}</Text>
        </View>
      </View>
      <Text style={styles.sub}>
        ارفع بيانات الوثيقة الرسمية لإتمام مراجعة KYC في TrustSponsor.
      </Text>

      <View style={styles.card}>
        <Text style={styles.label}>نوع الوثيقة</Text>
        <View style={styles.typeRow}>
          {DOC_TYPES.map((item) => {
            const active = docType === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                style={[styles.typeChip, active && styles.typeChipActive]}
                onPress={() => setDocType(item.key)}
              >
                <Text style={[styles.typeText, active && styles.typeTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>رقم الوثيقة</Text>
        <TextInput
          style={styles.input}
          value={documentNumber}
          onChangeText={setDocumentNumber}
          placeholder="أدخل رقم الوثيقة"
          placeholderTextColor="#64748b"
        />

        <Text style={styles.label}>رابط صورة الوجه الأمامي (URL)</Text>
        <TextInput
          style={styles.input}
          value={frontUrl}
          onChangeText={setFrontUrl}
          placeholder="https://..."
          placeholderTextColor="#64748b"
          autoCapitalize="none"
        />

        <Text style={styles.label}>رابط صورة الوجه الخلفي (اختياري)</Text>
        <TextInput
          style={styles.input}
          value={backUrl}
          onChangeText={setBackUrl}
          placeholder="https://..."
          placeholderTextColor="#64748b"
          autoCapitalize="none"
        />

        <Text style={styles.label}>ملاحظات إضافية</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={notes}
          onChangeText={setNotes}
          placeholder="أي تفاصيل إضافية للمراجع..."
          placeholderTextColor="#64748b"
          multiline
          numberOfLines={3}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {successMsg ? <Text style={styles.success}>{successMsg}</Text> : null}

        <TouchableOpacity
          style={[styles.primaryBtn, submitting && styles.disabled]}
          onPress={handleSubmit}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#04120c" />
          ) : (
            <Text style={styles.primaryText}>إرسال الوثائق</Text>
          )}
        </TouchableOpacity>
      </View>

      {onDone ? (
        <TouchableOpacity style={styles.secondaryBtn} onPress={onDone}>
          <Text style={styles.secondaryText}>رجوع</Text>
        </TouchableOpacity>
      ) : null}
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
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#070d16',
    borderWidth: 1,
    borderColor: '#24344d',
  },
  typeChipActive: {
    backgroundColor: '#102422',
    borderColor: '#10b981',
  },
  typeText: { color: '#cbd5e1', fontSize: 12, fontWeight: '600' },
  typeTextActive: { color: '#10b981', fontWeight: '700' },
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
  textArea: { minHeight: 80, textAlignVertical: 'top' },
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
