import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { apiRequest } from '../api/client';

interface PremiumPlansScreenProps {
  token: string;
}

type PlanKey = 'monthly' | 'yearly';

const PLANS: {
  key: PlanKey;
  title: string;
  price: string;
  period: string;
  badge?: string;
  features: string[];
}[] = [
  {
    key: 'monthly',
    title: 'الخطة الشهرية',
    price: '$19',
    period: 'شهرياً',
    features: [
      'أولوية في ظهور ملفك للرعاة',
      'محادثات غير محدودة بعد التوثيق',
      'تقارير أداء أساسية لعروض الرعاية',
    ],
  },
  {
    key: 'yearly',
    title: 'الخطة السنوية',
    price: '$179',
    period: 'سنوياً',
    badge: 'وفر أكثر',
    features: [
      'كل مزايا الخطة الشهرية',
      'شارة حساب مميز (Premium) طوال العام',
      'دعم أولوية لمراجعة العقود والضمان',
    ],
  },
];

export function PremiumPlansScreen({ token }: PremiumPlansScreenProps) {
  const [selected, setSelected] = useState<PlanKey>('yearly');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleSubscribe = async () => {
    try {
      setLoading(true);
      setError('');
      setSuccessMsg('');
      await apiRequest('/api/billing/subscriptions', token, {
        method: 'POST',
        body: JSON.stringify({
          plan: selected,
        }),
      });
      setSuccessMsg(
        selected === 'yearly'
          ? 'تم إرسال طلب تفعيل الاشتراك السنوي بنجاح'
          : 'تم إرسال طلب تفعيل الاشتراك الشهري بنجاح'
      );
    } catch (e: any) {
      setError(e?.message || 'تعذر تفعيل خطة الاشتراك حالياً');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>خطط TrustSponsor Premium</Text>
      <Text style={styles.sub}>
        اختر الخطة التي تناسبك لرفع موثوقية حسابك وزيادة فرص الرعاية.
      </Text>

      {PLANS.map((plan) => {
        const active = selected === plan.key;
        return (
          <TouchableOpacity
            key={plan.key}
            style={[styles.card, active && styles.cardActive]}
            onPress={() => setSelected(plan.key)}
          >
            <View style={styles.cardTop}>
              <Text style={styles.planTitle}>{plan.title}</Text>
              {plan.badge ? (
                <Text style={styles.badge}>{plan.badge}</Text>
              ) : null}
            </View>

            <View style={styles.priceRow}>
              <Text style={styles.price}>{plan.price}</Text>
              <Text style={styles.period}>/ {plan.period}</Text>
            </View>

            <View style={styles.featuresList}>
              {plan.features.map((feat, idx) => (
                <Text key={idx} style={styles.featureItem}>
                  • {feat}
                </Text>
              ))}
            </View>
          </TouchableOpacity>
        );
      })}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {successMsg ? <Text style={styles.success}>{successMsg}</Text> : null}

      <TouchableOpacity
        style={styles.primaryBtn}
        onPress={handleSubscribe}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#04120c" />
        ) : (
          <Text style={styles.primaryText}>
            {selected === 'yearly'
              ? 'اشترك في الخطة السنوية'
              : 'اشترك في الخطة الشهرية'}
          </Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  heading: { color: '#f8fafc', fontSize: 20, fontWeight: '700' },
  sub: { color: '#94a3b8', fontSize: 13, lineHeight: 19, marginBottom: 4 },
  card: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#24344d',
    gap: 8,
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
  planTitle: { color: '#f1f5f9', fontSize: 16, fontWeight: '700' },
  badge: {
    color: '#04120c',
    backgroundColor: '#10b981',
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  price: { color: '#10b981', fontSize: 28, fontWeight: '800' },
  period: { color: '#94a3b8', fontSize: 13 },
  featuresList: { gap: 4, marginTop: 4 },
  featureItem: { color: '#cbd5e1', fontSize: 13, lineHeight: 19 },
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
});
