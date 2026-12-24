import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  SafeAreaView,
} from 'react-native';
import type { UserProfile } from '../types';

export type AppRoute =
  | 'account_type'
  | 'otp_kyc'
  | 'profile_edit'
  | 'chat'
  | 'premium'
  | 'checkout';

export interface RenderScreenParams {
  route: AppRoute;
  navigate: (route: AppRoute) => void;
  token: string;
  profile: UserProfile | null;
  onProfileRefresh: () => Promise<void>;
}

interface AppNavigatorProps {
  token: string;
  profile: UserProfile | null;
  onTokenChange: (nextToken: string) => Promise<void> | void;
  onProfileRefresh: () => Promise<void>;
  renderScreen: (params: RenderScreenParams) => React.ReactNode;
}

const TABS: { key: AppRoute; label: string }[] = [
  { key: 'account_type', label: 'الحساب' },
  { key: 'profile_edit', label: 'الملف' },
  { key: 'otp_kyc', label: 'التحقق' },
  { key: 'chat', label: 'المحادثات' },
  { key: 'premium', label: 'الخطط' },
  { key: 'checkout', label: 'الرعاية' },
];

export function AppNavigator({
  token,
  profile,
  onTokenChange,
  onProfileRefresh,
  renderScreen,
}: AppNavigatorProps) {
  const [route, setRoute] = useState<AppRoute>('account_type');
  const [tokenInput, setTokenInput] = useState(token);
  const [showAuthBar, setShowAuthBar] = useState(!token);

  useEffect(() => {
    setTokenInput(token);
  }, [token]);

  const handleSaveToken = async () => {
    await onTokenChange(tokenInput.trim());
    setShowAuthBar(false);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.brand}>TrustSponsor</Text>
          <Text style={styles.meta}>
            {profile?.display_name || 'زائر'} • KYC: {profile?.kyc_status || 'pending'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.authBtn}
          onPress={() => setShowAuthBar((v) => !v)}
        >
          <Text style={styles.authBtnText}>{token ? 'تغيير التوكن' : 'إدخال التوكن'}</Text>
        </TouchableOpacity>
      </View>

      {showAuthBar ? (
        <View style={styles.authBar}>
          <TextInput
            style={styles.tokenInput}
            value={tokenInput}
            onChangeText={setTokenInput}
            placeholder="الصق Bearer Token هنا"
            placeholderTextColor="#64748b"
            autoCapitalize="none"
            secureTextEntry
          />
          <TouchableOpacity style={styles.saveTokenBtn} onPress={handleSaveToken}>
            <Text style={styles.saveTokenText}>حفظ</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.content}>
        {renderScreen({
          route,
          navigate: (next) => setRoute(next),
          token,
          profile,
          onProfileRefresh,
        })}
      </View>

      <View style={styles.tabBarWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabBar}
        >
          {TABS.map((tab) => {
            const active = route === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.tab, active && styles.tabActive]}
                onPress={() => setRoute(tab.key)}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#070d16' },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
    backgroundColor: '#0b1322',
  },
  brand: { color: '#f8fafc', fontSize: 17, fontWeight: '800' },
  meta: { color: '#94a3b8', fontSize: 11, marginTop: 2 },
  authBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#24344d',
    backgroundColor: '#0f172a',
  },
  authBtnText: { color: '#10b981', fontSize: 12, fontWeight: '700' },
  authBar: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    backgroundColor: '#0f172a',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  tokenInput: {
    flex: 1,
    backgroundColor: '#070d16',
    borderWidth: 1,
    borderColor: '#24344d',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: '#f8fafc',
    fontSize: 13,
  },
  saveTokenBtn: {
    backgroundColor: '#10b981',
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 8,
  },
  saveTokenText: { color: '#04120c', fontWeight: '700', fontSize: 13 },
  content: { flex: 1 },
  tabBarWrapper: {
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    backgroundColor: '#0b1322',
  },
  tabBar: { paddingHorizontal: 10, paddingVertical: 8, gap: 8 },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#24344d',
  },
  tabActive: {
    backgroundColor: '#102422',
    borderColor: '#10b981',
  },
  tabText: { color: '#cbd5e1', fontSize: 12, fontWeight: '600' },
  tabTextActive: { color: '#10b981', fontWeight: '700' },
});
