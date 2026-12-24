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

interface PremiumPlansScreenProps {
  token: string;
}

type PlanId = 'free' | 'pro' | 'enterprise';

interface PlanOption {
  id: PlanId;
  name: string;
  price: string;
  badge: string;
  features: string[];
}

const PLANS: PlanOption[] = [
  {
    id: 'free',
    name: 'الباقة المجانية',
    price: '$0 / شهر',
    badge: 'Starter',
    features: [
      'إنشاء ملف تعريفي أساسي',
      'تصفح السوق والمحادثات المحدودة',
      'توثيق KYC الأساسي',
    ],
  },
  {
    id: 'pro',
    name: 'باقة Pro',
    price: '$29 / شهر',
    badge: 'Popular',
    features: [
      'أولوية الظهور للرعاة والعلامات التجارية',
      'رسائل وعروض رعاية غير محدودة',
      'إحصاءات وتقارير أداء متقدمة',
    ],
  },
  {
    id: 'enterprise',
    name: 'باقة المؤسسات والفرق',
    price: '$99 / شهر',
    badge: 'Teams',
    features: [
      'إدارة متعددة للحسابات والرياضيين',
      'عقود رعاية مخصصة ودعم مباشر',
      'تحليلات متقدمة وتصدير البيانات',
    ],
  },
];

export function PremiumPlansScreen({ token }: PremiumPlansScreenProps) {
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('pro');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleSubscribe = async () => {
    setError('');
    setSuccessMsg('');
    if (!token) {
      setError('يرجى إدخال رمز الدخول (Bearer Token) أولاً من الشريط العلوي.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/api/marketplace/subscriptions/select', token, {
        method: 'POST',
        body: JSON.stringify({ plan_id: selectedPlan }),
      });
      setSuccessMsg(`تم تفعيل اختيار الباقة (${selectedPlan}) بنجاح.`);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'تعذر تفعيل الباقة المختارة.';
      setError(message || 'تعذر تفعيل الباقة المختارة.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>الخطط والباقات المدفوعة</Text>
      <Text style={styles.sub}>
        اختر الخطة المناسبة لزيادة فرص الرعاية وإدارة الحملات في TrustSponsor.
      </Text>

      <View style={styles.list}>
        {PLANS.map((plan) => {
          const active = selectedPlan === plan.id;
          return (
            <TouchableOpacity
              key={plan.id}
              style={[styles.card, active && styles.cardActive]}
              onPress={() => setSelectedPlan(plan.id)}
            >
              <View style={styles.cardTop}>
                <View>
                  <Text style={styles.planName}>{plan.name}</Text>
                  <Text style={styles.price}>{plan.price}</Text>
                </View>
                <Text style={[styles.badge, active && styles.badgeActive]}>
                  {plan.badge}
                </Text>
              </View>

              <View style={styles.features}>
                {plan.features.map((feat) => (
                  <Text key={feat} style={styles.featureText}>
                    • {feat}
                  </Text>
                ))}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {successMsg ? <Text style={styles.success}>{successMsg}</Text> : null}

      <TouchableOpacity
        style={[styles.primaryBtn, submitting && styles.disabled]}
        onPress={handleSubscribe}
        disabled={submitting}
      >
        {submitting ? (
          <ActivityIndicator color="#04120c" />
        ) : (
          <Text style={styles.primaryText}>تأكيد الاشتراك</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, backgroundColor: '#070d16', flexGrow: 1 },
  heading: { color: '#f8fafc', fontSize: 20, fontWeight: '700' },
  sub: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
  list: { gap: 10 },
  card: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#24344d',
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  cardActive: {
    borderColor: '#10b981',
    backgroundColor: '#102422',
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  planName: { color: '#f8fafc', fontSize: 16, fontWeight: '700' },
  price: { color: '#10b981', fontSize: 14, fontWeight: '700', marginTop: 2 },
  badge: {
    color: '#94a3b8',
    fontSize: 11,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#334155',
  },
  badgeActive: {
    color: '#10b981',
    borderColor: '#10b981',
  },
  features: { gap: 4 },
  featureText: { color: '#cbd5e1', fontSize: 13, lineHeight: 19 },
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
