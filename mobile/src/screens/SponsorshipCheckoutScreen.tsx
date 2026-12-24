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
import type { SponsorshipOffer, UserProfile } from '../types';

interface SponsorshipCheckoutScreenProps {
  token: string;
  profile: UserProfile | null;
  onGoVerify: () => void;
}

export function SponsorshipCheckoutScreen({
  token,
  profile,
  onGoVerify,
}: SponsorshipCheckoutScreenProps) {
  const [promoterId, setPromoterId] = useState('');
  const [title, setTitle] = useState('');
  const [amountUsd, setAmountUsd] = useState('500');
  const [currency, setCurrency] = useState('USD');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [offer, setOffer] = useState<SponsorshipOffer | null>(null);

  const isVerified = profile?.kyc_status === 'verified';

  const createSponsorship = async () => {
    const parsed = Number(amountUsd);
    if (!promoterId.trim() || !title.trim() || !Number.isFinite(parsed) || parsed <= 0) {
      setError('أدخل معرّف المروّج وعنوان الرعاية ومبلغاً صحيحاً');
      return;
    }
    try {
      setLoading(true);
      setError('');
      const created = await apiRequest<SponsorshipOffer>(
        '/api/billing/sponsorships',
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            promoter_user_id: promoterId.trim(),
            title: title.trim(),
            amount_cents: Math.round(parsed * 100),
            currency: currency.trim().toUpperCase() || 'USD',
          }),
        }
      );
      setOffer(created);
    } catch (e: any) {
      setError(e?.message || 'تعذر إنشاء اتفاقية الرعاية');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <KycGateBanner status={profile?.kyc_status} onPressVerify={onGoVerify} />

      <Text style={styles.heading}>إنشاء ودفع اتفاقية رعاية</Text>
      <Text style={styles.sub}>
        تُسجَّل العروض والمدفوعات في الباك-إند لربطها بحالات الضمان والصرف.
      </Text>

      <TextInput
        style={styles.input}
        value={promoterId}
        onChangeText={setPromoterId}
        placeholder="معرّف الرياضي أو الفريق (promoter_user_id)"
        placeholderTextColor="#64748b"
        autoCapitalize="none"
      />

      <TextInput
        style={styles.input}
        value={title}
        onChangeText={setTitle}
        placeholder="عنوان الرعاية (مثال: رعاية قميص الموسم)"
        placeholderTextColor="#64748b"
      />

      <View style={styles.row}>
        <TextInput
          style={[styles.input, styles.flex1]}
          value={amountUsd}
          onChangeText={setAmountUsd}
          placeholder="المبلغ"
          placeholderTextColor="#64748b"
          keyboardType="decimal-pad"
        />
        <TextInput
          style={[styles.input, styles.currencyInput]}
          value={currency}
          onChangeText={setCurrency}
          placeholder="USD"
          placeholderTextColor="#64748b"
          autoCapitalize="characters"
          maxLength={4}
        />
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <TouchableOpacity
        style={[styles.primaryBtn, !isVerified && styles.btnDisabled]}
        onPress={createSponsorship}
        disabled={!isVerified || loading}
      >
        {loading ? (
          <ActivityIndicator color="#04120c" />
        ) : (
          <Text style={styles.primaryText}>إرسال عرض الرعاية</Text>
        )}
      </TouchableOpacity>

      {offer ? (
        <View style={styles.resultBox}>
          <Text style={styles.resultTitle}>تم تسجيل الاتفاقية</Text>
          <Text style={styles.resultLine}>المعرّف: {offer.id}</Text>
          <Text style={styles.resultLine}>العنوان: {offer.title}</Text>
          <Text style={styles.resultLine}>
            المبلغ: {(offer.amount_cents / 100).toFixed(2)} {offer.currency}
          </Text>
          <Text style={styles.resultLine}>الحالة: {offer.status}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  heading: { color: '#f8fafc', fontSize: 20, fontWeight: '700' },
  sub: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
  row: { flexDirection: 'row', gap: 10 },
  flex1: { flex: 1 },
  currencyInput: { width: 92, textAlign: 'center' },
  input: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#24344d',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#f8fafc',
  },
  primaryBtn: {
    backgroundColor: '#10b981',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  btnDisabled: { backgroundColor: '#334155' },
  primaryText: { color: '#04120c', fontWeight: '700', fontSize: 15 },
  error: { color: '#ef4444', fontSize: 13 },
  resultBox: {
    marginTop: 6,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#10b981',
    gap: 4,
  },
  resultTitle: { color: '#10b981', fontWeight: '700', fontSize: 14, marginBottom: 4 },
  resultLine: { color: '#e2e8f0', fontSize: 13 },
});
