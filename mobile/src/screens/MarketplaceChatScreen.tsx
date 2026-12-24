import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiRequest } from '../api/client';
import type { UserProfile } from '../types';

interface MarketplaceChatScreenProps {
  token: string;
  profile: UserProfile | null;
  onGoVerify: () => void;
  onGoCheckout: () => void;
}

interface ChatMessage {
  id: string;
  sender_name?: string;
  sender_role?: string;
  body: string;
  created_at?: string;
}

export function MarketplaceChatScreen({
  token,
  profile,
  onGoVerify,
  onGoCheckout,
}: MarketplaceChatScreenProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const isVerified =
    profile?.kyc_status === 'verified' || profile?.kyc_status === 'approved';

  const loadMessages = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      setError('');
      const data = await apiRequest<ChatMessage[] | { messages?: ChatMessage[] }>(
        '/api/marketplace/messages',
        token
      );
      const list = Array.isArray(data) ? data : data?.messages ?? [];
      setMessages(list);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'تعذر تحميل الرسائل';
      setError(message || 'تعذر تحميل الرسائل');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || !token) return;
    setSending(true);
    setError('');
    try {
      const created = await apiRequest<ChatMessage>(
        '/api/marketplace/messages',
        token,
        {
          method: 'POST',
          body: JSON.stringify({ body: text }),
        }
      );
      setDraft('');
      if (created?.id) {
        setMessages((prev) => [...prev, created]);
      } else {
        await loadMessages();
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'تعذر إرسال الرسالة';
      setError(message || 'تعذر إرسال الرسالة');
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.banner}>
        <View style={styles.bannerTextWrap}>
          <Text style={styles.bannerTitle}>سوق الرعايات والمحادثات</Text>
          <Text style={styles.bannerSub}>
            {isVerified
              ? 'حسابك موثق ويمكنك إتمام عقود الرعاية.'
              : 'أكمل التحقق KYC لفتح جميع مزايا التعاقد.'}
          </Text>
        </View>
        <View style={styles.bannerActions}>
          {!isVerified ? (
            <TouchableOpacity style={styles.verifyBtn} onPress={onGoVerify}>
              <Text style={styles.verifyBtnText}>توثيق</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.checkoutBtn} onPress={onGoCheckout}>
            <Text style={styles.checkoutBtnText}>الدفع</Text>
          </TouchableOpacity>
        </View>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color="#10b981" />
        </View>
      ) : (
        <FlatList
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>
              لا توجد رسائل بعد. ابدأ محادثة مع الرعاة أو الرياضيين.
            </Text>
          }
          renderItem={({ item }) => (
            <View style={styles.bubble}>
              <Text style={styles.sender}>
                {item.sender_name || 'مستخدم'}
                {item.sender_role ? ` • ${item.sender_role}` : ''}
              </Text>
              <Text style={styles.body}>{item.body}</Text>
            </View>
          )}
        />
      )}

      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder={token ? 'اكتب رسالة...' : 'أدخل التوكن أولاً من الأعلى'}
          placeholderTextColor="#64748b"
          editable={Boolean(token) && !sending}
        />
        <TouchableOpacity
          style={[
            styles.sendBtn,
            (!token || sending || !draft.trim()) && styles.disabled,
          ]}
          onPress={handleSend}
          disabled={!token || sending || !draft.trim()}
        >
          {sending ? (
            <ActivityIndicator color="#04120c" size="small" />
          ) : (
            <Text style={styles.sendText}>إرسال</Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#070d16' },
  banner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    backgroundColor: '#0b1322',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  bannerTextWrap: { flex: 1 },
  bannerTitle: { color: '#f8fafc', fontSize: 15, fontWeight: '700' },
  bannerSub: { color: '#94a3b8', fontSize: 12, marginTop: 2 },
  bannerActions: { flexDirection: 'row', gap: 6 },
  verifyBtn: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  verifyBtnText: { color: '#f8fafc', fontSize: 12, fontWeight: '700' },
  checkoutBtn: {
    backgroundColor: '#10b981',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  checkoutBtnText: { color: '#04120c', fontSize: 12, fontWeight: '800' },
  error: {
    color: '#f87171',
    fontSize: 12,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: 14, gap: 10, flexGrow: 1 },
  empty: {
    color: '#64748b',
    textAlign: 'center',
    marginTop: 40,
    fontSize: 13,
  },
  bubble: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#24344d',
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  sender: { color: '#10b981', fontSize: 11, fontWeight: '700' },
  body: { color: '#f1f5f9', fontSize: 14, lineHeight: 20 },
  composer: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    backgroundColor: '#0b1322',
  },
  input: {
    flex: 1,
    backgroundColor: '#070d16',
    borderWidth: 1,
    borderColor: '#24344d',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#f8fafc',
    fontSize: 14,
  },
  sendBtn: {
    backgroundColor: '#10b981',
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendText: { color: '#04120c', fontWeight: '800', fontSize: 13 },
  disabled: { opacity: 0.55 },
});
