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

interface OtpKycScreenProps {
  token: string;
  profile: UserProfile | null;
  onProfileRefresh: () => Promise<void>;
  onGoChat: () => void;
}

export function OtpKycScreen({
  token,
  profile,
  onProfileRefresh,
  onGoChat,
}: OtpKycScreenProps) {
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [otpCode, setOtpCode] = useState('');
  const [fullName, setFullName] = useState(profile?.display_name ?? '');
  const [documentId, setDocumentId] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const handleSendOtp = async () => {
    setError('');
    setStatusMsg('');
    if (!token) {
      setError('يرجى إدخال رمز الدخول (Bearer Token) أولاً.');
      return;
    }
    const trimmedPhone = phone.trim();
    if (!trimmedPhone) {
      setError('أدخل رقم الهاتف لإرسال رمز OTP.');
      return;
    }
    setSendingOtp(true);
    try {
      await apiRequest('/api/marketplace/kyc/otp/send', token, {
        method: 'POST',
        body: JSON.stringify({ phone: trimmedPhone }),
      });
      setOtpSent(true);
      setStatusMsg('تم إرسال رمز التحقق OTP.');
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'تعذر إرسال رمز OTP.';
      setError(message || 'تعذر إرسال رمز OTP.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyKyc = async () => {
    setError('');
    setStatusMsg('');
    if (!token) {
      setError('يرجى إدخال رمز الدخول (Bearer Token) أولاً.');
      return;
    }
    const trimmedPhone = phone.trim();
    const trimmedOtp = otpCode.trim();
    const trimmedDocId = documentId.trim();
    if (!trimmedPhone || !trimmedOtp || !trimmedDocId) {
      setError('أدخل رقم الهاتف، رمز OTP، ورقم الوثيقة لإتمام التحقق.');
      return;
    }
    setVerifying(true);
    try {
      await apiRequest('/api/marketplace/kyc/verify', token, {
        method: 'POST',
        body: JSON.stringify({
          phone: trimmedPhone,
          otp: trimmedOtp,
          full_name: fullName.trim(),
          document_id: trimmedDocId,
        }),
      });
      await onProfileRefresh();
      setStatusMsg('تم إرسال طلب التحقق وتحديث حالة KYC.');
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'تعذر إتمام التحقق KYC.';
      setError(message || 'تعذر إتمام التحقق KYC.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.heading}>التحقق OTP / KYC</Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>
            {profile?.kyc_status || 'pending'}
          </Text>
        </View>
      </View>
      <Text style={styles.sub}>
        أكّد رقم الهاتف ثم أدخل بيانات الهوية لتفعيل التوثيق في TrustSponsor.
      </Text>

      <View style={styles.card}>
        <Text style={styles.label}>رقم الهاتف</Text>
        <TextInput
          style={styles.input}
          value={phone}
          onChangeText={setPhone}
          placeholder="+213..."
          placeholderTextColor="#64748b"
          keyboardType="phone-pad"
        />

        <TouchableOpacity
          style={[styles.secondaryBtn, sendingOtp && styles.disabled]}
          onPress={handleSendOtp}
          disabled={sendingOtp}
        >
          {sendingOtp ? (
            <ActivityIndicator color="#10b981" />
          ) : (
            <Text style={styles.secondaryText}>
              {otpSent ? 'إعادة إرسال رمز OTP' : 'إرسال رمز OTP'}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>رمز OTP</Text>
        <TextInput
          style={styles.input}
          value={otpCode}
          onChangeText={setOtpCode}
          placeholder="123456"
          placeholderTextColor="#64748b"
          keyboardType="number-pad"
        />

        <Text style={styles.label}>الاسم الكامل</Text>
        <TextInput
          style={styles.input}
          value={fullName}
          onChangeText={setFullName}
          placeholder="الاسم كما في الوثيقة"
          placeholderTextColor="#64748b"
        />

        <Text style={styles.label}>رقم بطاقة التعريف / الوثيقة</Text>
        <TextInput
          style={styles.input}
          value={documentId}
          onChangeText={setDocumentId}
          placeholder="رقم الوثيقة"
          placeholderTextColor="#64748b"
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {statusMsg ? <Text style={styles.success}>{statusMsg}</Text> : null}

        <TouchableOpacity
          style={[styles.primaryBtn, verifying && styles.disabled]}
          onPress={handleVerifyKyc}
          disabled={verifying}
        >
          {verifying ? (
            <ActivityIndicator color="#04120c" />
          ) : (
            <Text style={styles.primaryText}>تأكيد التحقق KYC</Text>
          )}
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.linkBtn} onPress={onGoChat}>
        <Text style={styles.linkText}>الانتقال إلى المحادثات</Text>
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
  error: { color: '#ef4444', fontSize: 13 },
  success: { color: '#10b981', fontSize: 13 },
  primaryBtn: {
    backgroundColor: '#10b981',
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryText: { color: '#04120c', fontSize: 15, fontWeight: '700' },
  secondaryBtn: {
    backgroundColor: '#102422',
    borderWidth: 1,
    borderColor: '#10b981',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  secondaryText: { color: '#10b981', fontSize: 14, fontWeight: '700' },
  linkBtn: {
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#24344d',
    backgroundColor: '#0b1322',
    alignItems: 'center',
  },
  linkText: { color: '#e2e8f0', fontSize: 13, fontWeight: '600' },
  disabled: { opacity: 0.6 },
});
