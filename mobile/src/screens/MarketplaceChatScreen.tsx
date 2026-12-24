import React, { useCallback, useEffect, useState } from 'react';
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

interface MarketplaceChatScreenProps {
  token: string;
  profile: UserProfile | null;
  onGoVerify: () => void;
  onGoCheckout: () => void;
}

interface ConversationItem {
  id: string;
  title?: string;
  peer_user_id?: string;
  last_message?: string;
}

interface MessageItem {
  id: string;
  sender_id?: string;
  body: string;
  created_at?: string;
}

export function MarketplaceChatScreen({
  token,
  profile,
  onGoVerify,
  onGoCheckout,
}: MarketplaceChatScreenProps) {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>('');
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [peerId, setPeerId] = useState('');
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const isVerified = profile?.kyc_status === 'verified';

  const loadConversations = useCallback(async () => {
    if (!token) return;
    try {
      setLoading(true);
      setError('');
      const data = await apiRequest<ConversationItem[]>(
        '/api/marketplace/conversations',
        token
      );
      const list = Array.isArray(data) ? data : [];
      setConversations(list);
      if (!activeConvId && list.length > 0) {
        setActiveConvId(list[0].id);
      }
    } catch (e: any) {
      setError(e?.message || 'تعذر جلب المحادثات');
    } finally {
      setLoading(false);
    }
  }, [token, activeConvId]);

  const loadMessages = useCallback(
    async (convId: string) => {
      if (!token || !convId) return;
      try {
        const data = await apiRequest<MessageItem[]>(
          `/api/marketplace/conversations/${convId}/messages`,
          token
        );
        setMessages(Array.isArray(data) ? data : []);
      } catch (e: any) {
        setError(e?.message || 'تعذر تحميل الرسائل');
      }
    },
    [token]
  );

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (activeConvId) {
      loadMessages(activeConvId);
    }
  }, [activeConvId, loadMessages]);

  const startConversation = async () => {
    if (!peerId.trim()) {
      setError('أدخل معرّف الطرف الآخر لبدء المحادثة');
      return;
    }
    try {
      setLoading(true);
      setError('');
      const created = await apiRequest<ConversationItem>(
        '/api/marketplace/conversations',
        token,
        {
          method: 'POST',
          body: JSON.stringify({ peer_user_id: peerId.trim() }),
        }
      );
      setPeerId('');
      await loadConversations();
      if (created?.id) {
        setActiveConvId(created.id);
      }
    } catch (e: any) {
      setError(e?.message || 'تعذر بدء المحادثة');
    } finally {
      setLoading(false);
    }
  };

  const sendMessage = async () => {
    if (!activeConvId || !draft.trim()) return;
    try {
      setSending(true);
      setError('');
      await apiRequest(
        `/api/marketplace/conversations/${activeConvId}/messages`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({ body: draft.trim() }),
        }
      );
      setDraft('');
      await loadMessages(activeConvId);
    } catch (e: any) {
      setError(e?.message || 'تعذر إرسال الرسالة');
    } finally {
      setSending(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <KycGateBanner status={profile?.kyc_status} onPressVerify={onGoVerify} />

      <View style={styles.headerRow}>
        <Text style={styles.heading}>المحادثات المباشرة</Text>
        <TouchableOpacity style={styles.checkoutBtn} onPress={onGoCheckout}>
          <Text style={styles.checkoutText}>إنشاء عرض رعاية</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.newChatRow}>
        <TextInput
          style={[styles.input, styles.flex1]}
          value={peerId}
          onChangeText={setPeerId}
          placeholder="معرّف المستخدم لبدء محادثة"
          placeholderTextColor="#64748b"
          autoCapitalize="none"
        />
        <TouchableOpacity
          style={[styles.startBtn, !isVerified && styles.btnDisabled]}
          onPress={startConversation}
          disabled={!isVerified || loading}
        >
          <Text style={styles.startText}>بدء</Text>
        </TouchableOpacity>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading && conversations.length === 0 ? (
        <ActivityIndicator color="#10b981" style={{ marginVertical: 12 }} />
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.convStrip}>
        {conversations.map((conv) => {
          const active = conv.id === activeConvId;
          return (
            <TouchableOpacity
              key={conv.id}
              style={[styles.convChip, active && styles.convChipActive]}
              onPress={() => setActiveConvId(conv.id)}
            >
              <Text style={[styles.convTitle, active && styles.convTitleActive]}>
                {conv.title || conv.peer_user_id || `محادثة ${conv.id.slice(0, 6)}`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.messagesBox}>
        {messages.length === 0 ? (
          <Text style={styles.emptyText}>لا توجد رسائل بعد في هذه المحادثة.</Text>
        ) : (
          messages.map((msg) => {
            const isMine = profile?.id && msg.sender_id === profile.id;
            return (
              <View
                key={msg.id}
                style={[styles.msgBubble, isMine ? styles.msgMine : styles.msgOther]}
              >
                <Text style={styles.msgText}>{msg.body}</Text>
              </View>
            );
          })
        )}
      </View>

      <View style={styles.composerRow}>
        <TextInput
          style={[styles.input, styles.flex1]}
          value={draft}
          onChangeText={setDraft}
          placeholder="اكتب رسالتك..."
          placeholderTextColor="#64748b"
          editable={isVerified && !!activeConvId}
        />
        <TouchableOpacity
          style={[
            styles.sendBtn,
            (!isVerified || !activeConvId || !draft.trim()) && styles.btnDisabled,
          ]}
          onPress={sendMessage}
          disabled={!isVerified || !activeConvId || !draft.trim() || sending}
        >
          {sending ? (
            <ActivityIndicator color="#04120c" size="small" />
          ) : (
            <Text style={styles.sendText}>إرسال</Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heading: { color: '#f8fafc', fontSize: 20, fontWeight: '700' },
  checkoutBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#10b981',
    backgroundColor: '#102422',
  },
  checkoutText: { color: '#10b981', fontSize: 12, fontWeight: '700' },
  newChatRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  composerRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  flex1: { flex: 1 },
  input: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#24344d',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: '#f8fafc',
  },
  startBtn: {
    backgroundColor: '#10b981',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
  },
  startText: { color: '#04120c', fontWeight: '700', fontSize: 14 },
  sendBtn: {
    backgroundColor: '#10b981',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
  },
  sendText: { color: '#04120c', fontWeight: '700', fontSize: 14 },
  btnDisabled: { backgroundColor: '#334155' },
  error: { color: '#ef4444', fontSize: 13 },
  convStrip: { flexDirection: 'row', maxHeight: 42 },
  convChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#24344d',
    marginRight: 8,
  },
  convChipActive: { borderColor: '#10b981', backgroundColor: '#102422' },
  convTitle: { color: '#cbd5e1', fontSize: 12, fontWeight: '600' },
  convTitleActive: { color: '#10b981' },
  messagesBox: {
    minHeight: 220,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#24344d',
    gap: 8,
  },
  emptyText: { color: '#64748b', fontSize: 13, textAlign: 'center', marginTop: 24 },
  msgBubble: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    maxWidth: '85%',
  },
  msgMine: {
    alignSelf: 'flex-end',
    backgroundColor: '#102422',
    borderWidth: 1,
    borderColor: '#10b981',
  },
  msgOther: {
    alignSelf: 'flex-start',
    backgroundColor: '#1e293b',
  },
  msgText: { color: '#f8fafc', fontSize: 13, lineHeight: 18 },
});
