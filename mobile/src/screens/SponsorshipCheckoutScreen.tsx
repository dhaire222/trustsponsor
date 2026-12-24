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

interface SponsorshipCheckoutScreenProps {
  token: string;
  profile: UserProfile | null;
  onGoVerify: () => void;
}

type PaymentMethod = 'card' | 'bank_transfer' | 'escrow';

const PAYMENT_METHODS: { key: PaymentMethod; label: string; hint: string }[] = [
  { key: 'escrow', label: 'ضمان العقد (Escrow)', hint: 'حفظ المبلغ حتى تسليم بنود الرعاية' },
  { key: 'card', label: 'بطاقة بنكية', hint: 'دفع مباشر عبر بوابة الدفع' },
  { key: 'bank_transfer', label: 'تحويل بنكي', hint: 'إرفاق مرجع التحويل للتأكيد' },
];

export function SponsorshipCheckoutScreen({
  token,
  profile,
  onGoVerify,
}: SponsorshipCheckoutScreenProps) {
  const [recipientName, setRecipientName] = useState('');
  const [campaignTitle, setCampaignTitle] = useState('');
  const [amount, setAmount] = useState('500');
  const [currency, setCurrency] = useState('USD');
  const [method, setMethod] = useState<PaymentMethod>('escrow');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const isVerified =
    profile?.kyc_status === 'verified' || profile?.kyc_status === 'approved';

  const handleCheckout = async () => {
    setError('');
    setSuccessMsg('');

    if (!token) {
      setError('يرجى إدخال رمز الدخول (Bearer Token) أولاً من الشريط العلوي.');
      return;
    }

    const numericAmount = Number(amount);
    if (
      !recipientName.trim() ||
      !campaignTitle.trim() ||
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0
    ) {
      setError('أدخل اسم الطرف المستفيد، عنوان الحملة، ومبلغاً صحيحاً.');
      return;
    }

    const normalizedCurrency = currency.trim().toUpperCase() || 'USD';

    setSubmitting(true);
    try {
      const res = await apiRequest<{ id?: string; reference?: string }>(
        '/api/marketplace/sponsorships/checkout',
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            recipient_name: recipientName.trim(),
            campaign_title: campaignTitle.trim(),
            amount: numericAmount,
            currency: normalizedCurrency,
            payment_method: method,
          }),
        }
      );
      const refCode = res?.reference || res?.id;
      setSuccessMsg(
        refCode
          ? `تم إنشاء طلب الرعاية بنجاح (المرجع: ${refCode}).`
          : 'تم إنشاء طلب الرعاية بنجاح.'
      );
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'تعذر إتمام عملية الدفع.';
      setError(message || 'تعذر إتمام عملية الدفع.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>إتمام طلب الرعاية (Checkout)</Text>
      <Text style={styles.sub}>
        أنشئ اتفاقية رعاية وحدد وسيلة الدفع المناسبة في TrustSponsor.
      </Text>

      {!isVerified ? (
        <View style={styles.warnBox}>
          <Text style={styles.warnText}>
            حالة KYC الحالية: {profile?.kyc_status || 'pending'}. يُنصح بإتمام التحقق قبل الدفع.
          </Text>
          <TouchableOpacity style={styles.warnBtn} onPress={onGoVerify}>
            <Text style={styles.warnBtnText}>التحقق الآن</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.label}>الرياضي / الفريق / المستفيد</Text>
        <TextInput
          style={styles.input}
          value={recipientName}
          onChangeText={setRecipientName}
          placeholder="مثال: Colombia أو اسم الرياضي"
          placeholderTextColor="#64748b"
        />

        <Text style={styles.label}>عنوان الحملة أو العقد</Text>
        <TextInput
          style={styles.input}
          value={campaignTitle}
          onChangeText={setCampaignTitle}
          placeholder="مثال: رعاية موسم ألعاب القوى"
          placeholderTextColor="#64748b"
        />

        <View style={styles.row}>
          <View style={styles.flex1}>
            <Text style={styles.label}>المبلغ</Text>
            <TextInput
              style={styles.input}
              value={amount}
              onChangeText={setAmount}
              placeholder="500"
              placeholderTextColor="#64748b"
              keyboardType="decimal-pad"
            />
          </View>
          <View style={styles.currencyBox}>
            <Text style={styles.label}>العملة</Text>
            <TextInput
              style={styles.input}
              value={currency}
              onChangeText={setCurrency}
              placeholder="USD"
              placeholderTextColor="#64748b"
              autoCapitalize="characters"
            />
          </View>
        </View>

        <Text style={styles.label}>وسيلة الدفع</Text>
        <View style={styles.methods}>
          {PAYMENT_METHODS.map((item) => {
            const active = method === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                style={[styles.methodCard, active && styles.methodActive]}
                onPress={() => setMethod(item.key)}
              >
                <Text style={[styles.methodTitle, active && styles.methodTitleActive]}>
                  {item.label}
                </Text>
                <Text style={styles.methodHint}>{item.hint}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {successMsg ? <Text style={styles.success}>{successMsg}</Text> : null}

        <TouchableOpacity
          style={[styles.primaryBtn, submitting && styles.disabled]}
          onPress={handleCheckout}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#04120c" />
          ) : (
            <Text style={styles.primaryText}>تأكيد وإرسال طلب الرعاية</Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, backgroundColor: '#070d16', flexGrow: 1 },
  heading: { color: '#f8fafc', fontSize: 20, fontWeight: '700' },
  sub: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
  warnBox: {
    backgroundColor: '#1f1a0d',
    borderWidth: 1,
    borderColor: '#f59e0b',
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  warnText: { color: '#fde68a', fontSize: 12, lineHeight: 18 },
  warnBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#f59e0b',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  warnBtnText: { color: '#1f1300', fontSize: 12, fontWeight: '800' },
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
  row: { flexDirection: 'row', gap: 10 },
  flex1: { flex: 1 },
  currencyBox: { width: 96 },
  methods: { gap: 8 },
  methodCard: {
    backgroundColor: '#0b1322',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 10,
    padding: 12,
    gap: 2,
  },
  methodActive: {
    borderColor: '#10b981',
    backgroundColor: '#102422',
  },
  methodTitle: { color: '#f1f5f9', fontSize: 14, fontWeight: '700' },
  methodTitleActive: { color: '#10b981' },
  methodHint: { color: '#94a3b8', fontSize: 12 },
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
  disabled: { opacity: 0.6 },
});
