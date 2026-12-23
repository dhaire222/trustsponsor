import React, { useEffect, useState, useCallback } from 'react';
import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  StatusBar,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { VerificationUploadScreen } from './src/screens/VerificationUploadScreen';

type TabKey = 'offers' | 'contracts' | 'messages' | 'verify' | 'account';

interface OfferItem {
  id: string;
  title: string;
  sport: string;
  region: string;
  budget: string;
  club: string;
}

interface ContractItem {
  id: string;
  code: string;
  title: string;
  status: string;
  escrow: string;
  amount: string;
}

interface MessageItem {
  id: string;
  sender: string;
  text: string;
}

const STORAGE_KEYS = {
  apiBaseUrl: '@trustsponsor_api_url',
  bearerToken: '@trustsponsor_token',
  role: '@trustsponsor_role',
};

const FALLBACK_OFFERS: OfferItem[] = [
  { id: '1', title: 'رعاية قميص الفريق الأول', sport: 'كرة القدم', region: 'قسنطينة', budget: '$12,000', club: 'نادي النخبة' },
  { id: '2', title: 'تغطية بطولة ألعاب القوى', sport: 'ألعاب القوى', region: 'الجزائر', budget: '$5,500', club: 'رابطة الشرق' },
];

const FALLBACK_CONTRACTS: ContractItem[] = [
  { id: 'c1', code: 'TS-104', title: 'رعاية قميص', status: 'نشط', escrow: 'محجوز', amount: '$12,000' },
];

const FALLBACK_MESSAGES: MessageItem[] = [
  { id: 'm1', sender: 'النادي', text: 'مرحباً، هل يمكن إرسال تفاصيل الحملة الترويجية؟' },
];

export default function App() {
  const [tab, setTab] = useState<TabKey>('offers');
  const [apiBaseUrl, setApiBaseUrl] = useState('http://localhost:3000');
  const [bearerToken, setBearerToken] = useState('');
  const [role, setRole] = useState<'promoter' | 'organization'>('promoter');

  const [search, setSearch] = useState('');
  const [offers, setOffers] = useState<OfferItem[]>(FALLBACK_OFFERS);
  const [contracts, setContracts] = useState<ContractItem[]>(FALLBACK_CONTRACTS);
  const [messages, setMessages] = useState<MessageItem[]>(FALLBACK_MESSAGES);

  const [appliedIds, setAppliedIds] = useState<string[]>([]);
  const [draftMsg, setDraftMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const cleanBaseUrl = apiBaseUrl.trim().replace(/\/+$/, '');

  const buildHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (bearerToken.trim()) {
      headers.Authorization = `Bearer ${bearerToken.trim()}`;
    }
    return headers;
  }, [bearerToken]);

  const loadSettings = useCallback(async () => {
    try {
      const [savedUrl, savedToken, savedRole] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.apiBaseUrl),
        AsyncStorage.getItem(STORAGE_KEYS.bearerToken),
        AsyncStorage.getItem(STORAGE_KEYS.role),
      ]);
      if (savedUrl) setApiBaseUrl(savedUrl);
      if (savedToken) setBearerToken(savedToken);
      if (savedRole === 'promoter' || savedRole === 'organization') setRole(savedRole);
    } catch {
      // تجاهل أخطاء التخزين المحلي عند أول تشغيل
    }
  }, []);

  const saveSettings = async () => {
    try {
      await Promise.all([
        AsyncStorage.setItem(STORAGE_KEYS.apiBaseUrl, cleanBaseUrl),
        AsyncStorage.setItem(STORAGE_KEYS.bearerToken, bearerToken.trim()),
        AsyncStorage.setItem(STORAGE_KEYS.role, role),
      ]);
      setStatusBanner('تم حفظ إعدادات الاتصال محلياً.');
      await syncAll();
    } catch {
      setStatusBanner('تعذر حفظ الإعدادات محلياً.');
    }
  };

  const syncAll = useCallback(async () => {
    if (!cleanBaseUrl || cleanBaseUrl.includes('localhost')) {
      return;
    }
    setLoading(true);
    try {
      const headers = buildHeaders();

      const [offersRes, contractsRes, messagesRes] = await Promise.allSettled([
        fetch(`${cleanBaseUrl}/api/offers`, { headers }),
        fetch(`${cleanBaseUrl}/api/contracts`, { headers }),
        fetch(`${cleanBaseUrl}/api/messages`, { headers }),
      ]);

      if (offersRes.status === 'fulfilled' && offersRes.value.ok) {
        const data = await offersRes.value.json();
        if (Array.isArray(data?.offers)) setOffers(data.offers);
      }

      if (contractsRes.status === 'fulfilled' && contractsRes.value.ok) {
        const data = await contractsRes.value.json();
        if (Array.isArray(data?.contracts)) setContracts(data.contracts);
      }

      if (messagesRes.status === 'fulfilled' && messagesRes.value.ok) {
        const data = await messagesRes.value.json();
        if (Array.isArray(data?.messages)) setMessages(data.messages);
      }

      setStatusBanner('تمت مزامنة البيانات مع السيرفر.');
    } catch {
      setStatusBanner('تعذر الوصول للسيرفر؛ يتم عرض البيانات المحلية.');
    } finally {
      setLoading(false);
    }
  }, [cleanBaseUrl, buildHeaders]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    syncAll();
  }, [syncAll]);

  const applyToOffer = async (offerId: string) => {
    if (appliedIds.includes(offerId)) return;

    setAppliedIds((prev) => [...prev, offerId]);

    if (!cleanBaseUrl || cleanBaseUrl.includes('localhost')) {
      setStatusBanner('تم تسجيل الطلب محلياً (أدخل رابط سيرفر حقيقي للمزامنة).');
      return;
    }

    try {
      const res = await fetch(`${cleanBaseUrl}/api/offers/${offerId}/apply`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({ role }),
      });
      if (!res.ok) {
        setStatusBanner('تم حفظ الطلب محلياً لكن السيرفر أعاد حالة غير ناجحة.');
        return;
      }
      setStatusBanner('تم إرسال طلب الرعاية إلى السيرفر.');
      await syncAll();
    } catch {
      setStatusBanner('تعذر إرسال الطلب؛ تم إبقاؤه محلياً.');
    }
  };

  const sendMessage = async () => {
    const text = draftMsg.trim();
    if (!text) return;

    const optimistic: MessageItem = { id: String(Date.now()), sender: 'أنت', text };
    setMessages((prev) => [...prev, optimistic]);
    setDraftMsg('');

    if (!cleanBaseUrl || cleanBaseUrl.includes('localhost')) {
      return;
    }

    try {
      const res = await fetch(`${cleanBaseUrl}/api/messages`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({ text, role }),
      });
      if (res.ok) {
        await syncAll();
      }
    } catch {
      setStatusBanner('تم إرسال الرسالة محلياً بانتظار اتصال السيرفر.');
    }
  };

  const filteredOffers = offers.filter(
    (o) =>
      o.title.toLowerCase().includes(search.toLowerCase()) ||
      o.sport.toLowerCase().includes(search.toLowerCase()) ||
      o.region.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor="#070d16" />

      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>TrustSponsor</Text>
          <Text style={styles.sub}>سوق الرعاية الرياضية والامتثال</Text>
        </View>
        <View style={styles.pill}>
          <Text style={styles.pillText}>{role === 'promoter' ? 'مروّج' : 'نادي/مؤسسة'}</Text>
        </View>
      </View>

      {statusBanner && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>{statusBanner}</Text>
        </View>
      )}

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {loading && (
          <View style={styles.loaderRow}>
            <ActivityIndicator color="#34d399" />
            <Text style={styles.meta}>جاري المزامنة...</Text>
          </View>
        )}

        {tab === 'offers' && (
          <View style={styles.stack}>
            <TextInput
              style={styles.input}
              value={search}
              onChangeText={setSearch}
              placeholder="ابحث بالرياضة أو المدينة أو اسم العرض..."
              placeholderTextColor="#64748b"
            />
            {filteredOffers.map((offer) => {
              const applied = appliedIds.includes(offer.id);
              return (
                <View key={offer.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{offer.title}</Text>
                  <Text style={styles.meta}>{offer.club} • {offer.sport} • {offer.region}</Text>
                  <Text style={styles.budget}>الميزانية: {offer.budget}</Text>
                  <TouchableOpacity
                    style={[styles.btn, applied && styles.btnDone]}
                    onPress={() => applyToOffer(offer.id)}
                  >
                    <Text style={styles.btnText}>{applied ? 'تم تقديم الطلب' : 'تقديم عرض رعاية'}</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}

        {tab === 'contracts' && (
          <View style={styles.stack}>
            {contracts.map((c) => (
              <View key={c.id} style={styles.card}>
                <Text style={styles.cardTitle}>عقد #{c.code} — {c.title}</Text>
                <Text style={styles.meta}>الحالة: {c.status} • الضمان المالي (Escrow): {c.escrow}</Text>
                <Text style={styles.budget}>القيمة: {c.amount}</Text>
              </View>
            ))}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>الطلبات المقدّمة: {appliedIds.length}</Text>
              <Text style={styles.meta}>تتم مزامنة العقود تلقائياً عند ربط السيرفر.</Text>
            </View>
          </View>
        )}

        {tab === 'messages' && (
          <View style={styles.stack}>
            {messages.map((m) => (
              <View key={m.id} style={styles.card}>
                <Text style={styles.meta}>{m.sender}</Text>
                <Text style={styles.cardTitle}>{m.text}</Text>
              </View>
            ))}
            <View style={styles.row}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={draftMsg}
                onChangeText={setDraftMsg}
                placeholder="اكتب رسالة للعقد..."
                placeholderTextColor="#64748b"
              />
              <TouchableOpacity style={styles.smallBtn} onPress={sendMessage}>
                <Text style={styles.btnText}>إرسال</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {tab === 'verify' && (
          <View style={styles.card}>
            <VerificationUploadScreen apiBaseUrl={cleanBaseUrl} bearerToken={bearerToken.trim()} />
          </View>
        )}

        {tab === 'account' && (
          <View style={styles.stack}>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>الدور والحساب</Text>
              <View style={styles.row}>
                <TouchableOpacity
                  style={[styles.chip, role === 'promoter' && styles.chipActive]}
                  onPress={() => setRole('promoter')}
                >
                  <Text style={styles.chipText}>مروّج (Promoter)</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.chip, role === 'organization' && styles.chipActive]}
                  onPress={() => setRole('organization')}
                >
                  <Text style={styles.chipText}>نادي / مؤسسة</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.label}>API Base URL (استخدم رابط HTTPS أو IP الشبكة، لا localhost على الهاتف)</Text>
              <TextInput
                style={styles.input}
                value={apiBaseUrl}
                onChangeText={setApiBaseUrl}
                autoCapitalize="none"
              />
              <Text style={[styles.label, { marginTop: 10 }]}>Bearer Token</Text>
              <TextInput
                style={styles.input}
                value={bearerToken}
                onChangeText={setBearerToken}
                placeholder="eyJ..."
                placeholderTextColor="#64748b"
                autoCapitalize="none"
                secureTextEntry
              />
              <TouchableOpacity style={styles.btn} onPress={saveSettings}>
                <Text style={styles.btnText}>حفظ ومزامنة</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>

      <View style={styles.tabBar}>
        {[
          { key: 'offers', label: 'العروض' },
          { key: 'contracts', label: 'عقودي' },
          { key: 'messages', label: 'الرسائل' },
          { key: 'verify', label: 'التحقق' },
          { key: 'account', label: 'الحساب' },
        ].map((item) => {
          const active = tab === item.key;
          return (
            <TouchableOpacity key={item.key} style={styles.tabItem} onPress={() => setTab(item.key as TabKey)}>
              <Text style={[styles.tabLabel, active && styles.tabActive]}>{item.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#070d16' },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#0d1626',
    borderBottomWidth: 1,
    borderBottomColor: '#1e2f47',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brand: { color: '#f8fafc', fontSize: 17, fontWeight: '700' },
  sub: { color: '#94a3b8', fontSize: 12 },
  pill: { backgroundColor: '#13243b', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  pillText: { color: '#34d399', fontSize: 12, fontWeight: '700' },
  banner: {
    backgroundColor: '#10243a',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#1e3a5f',
  },
  bannerText: { color: '#bae6fd', fontSize: 12 },
  loaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  body: { padding: 14, paddingBottom: 28 },
  stack: { gap: 12 },
  card: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e2f47',
    borderRadius: 14,
    padding: 14,
    gap: 6,
  },
  cardTitle: { color: '#f8fafc', fontSize: 15, fontWeight: '700' },
  meta: { color: '#94a3b8', fontSize: 12 },
  budget: { color: '#38bdf8', fontSize: 13, fontWeight: '700', marginTop: 2 },
  label: { color: '#cbd5e1', fontSize: 12, fontWeight: '600' },
  input: {
    backgroundColor: '#162238',
    borderWidth: 1,
    borderColor: '#263a59',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#f8fafc',
    fontSize: 13,
  },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 6 },
  btn: { backgroundColor: '#10b981', paddingVertical: 10, borderRadius: 10, alignItems: 'center', marginTop: 6 },
  btnDone: { backgroundColor: '#1e3a5f' },
  smallBtn: { backgroundColor: '#10b981', paddingHorizontal: 16, paddingVertical: 11, borderRadius: 10 },
  btnText: { color: '#04130d', fontWeight: '700', fontSize: 13 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: '#162238' },
  chipActive: { backgroundColor: 'rgba(16, 185, 129, 0.2)', borderWidth: 1, borderColor: '#10b981' },
  chipText: { color: '#e2e8f0', fontSize: 12, fontWeight: '600' },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#0d1626',
    borderTopWidth: 1,
    borderTopColor: '#1e2f47',
    paddingVertical: 8,
  },
  tabItem: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  tabLabel: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
  tabActive: { color: '#34d399', fontWeight: '700' },
});
