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
  const [target, setTarget] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'request' | 'verify'>('request');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const isVerified = profile?.kyc_status === 'verified';

  const requestOtp = async () => {
    if (!target.trim()) {
      setError('أدخل رقم الهاتف أو البريد الإلكتروني أولاً');
      return;
    }
    try {
      setLoading(true);
      setError('');
      setInfoMsg('');
      await apiRequest('/api/otp/send', token, {
        method: 'POST',
        body: JSON.stringify({ target: target.trim() }),
      });
      setStep('verify');
      setInfoMsg('تم إرسال رمز التحقق بنجاح. أدخل الرمز لإتمام التوثيق.');
    } catch (e: any) {
      setError(e?.message || 'تعذر إرسال رمز التحقق');
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    if (!code.trim()) {
      setError('أدخل رمز التحقق (OTP)');
      return;
    }
    try {
      setLoading(true);
      setError('');
      setInfoMsg('');
      await apiRequest('/api/otp/verify', token, {
        method: 'POST',
        body: JSON.stringify({
          target: target.trim(),
          code: code.trim(),
        }),
      });
      await onProfileRefresh();
      setInfoMsg('تم تأكيد الرمز وتحديث حالة التحقق بنجاح');
    } catch (e: any) {
      setError(e?.message || 'رمز التحقق غير صحيح أو منتهي الصلاحية');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <KycGateBanner status={profile?.kyc_status} onPressVerify={() => {}} />

      <Text style={styles.heading}>التحقق بالرمز (OTP / KYC)</Text>
      <Text style={styles.sub}>
        أكّد هويتك عبر رمز OTP لتفعيل المحادثات المباشرة وإنشاء اتفاقيات الرعاية.
      </Text>

      <TextInput
        style={styles.input}
        value={target}
        onChangeText={setTarget}
        placeholder="رقم الهاتف أو البريد الإلكتروني"
        placeholderTextColor="#64748b"
        autoCapitalize="none"
        keyboardType="email-address"
        editable={!isVerified}
      />

      {step === 'verify' && !isVerified ? (
        <TextInput
          style={styles.input}
          value={code}
          onChangeText={setCode}
          placeholder="رمز التحقق (OTP)"
          placeholderTextColor="#64748b"
          keyboardType="number-pad"
          maxLength={8}
        />
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {infoMsg ? <Text style={styles.success}>{infoMsg}</Text> : null}

      {!isVerified ? (
        step === 'request' ? (
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={requestOtp}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#04120c" />
            ) : (
              <Text style={styles.primaryText}>إرسال رمز التحقق</Text>
            )}
          </TouchableOpacity>
        ) : (
          <View style={styles.actionsCol}>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={verifyOtp}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#04120c" />
              ) : (
                <Text style={styles.primaryText}>تأكيد الرمز</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={requestOtp}
              disabled={loading}
            >
              <Text style={styles.secondaryText}>إعادة إرسال الرمز</Text>
            </TouchableOpacity>
          </View>
        )
      ) : (
        <TouchableOpacity style={styles.primaryBtn} onPress={onGoChat}>
          <Text style={styles.primaryText}>الانتقال إلى المحادثات</Text>
        </TouchableOpacity>
      )}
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
  actionsCol: { gap: 10 },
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
