import React, { useCallback, useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { apiRequest, getStoredToken, setStoredToken } from './src/api/client';
import { AppNavigator } from './src/navigation/AppNavigator';
import { AccountTypeScreen } from './src/screens/AccountTypeScreen';
import { OtpKycScreen } from './src/screens/OtpKycScreen';
import { ProfileEditScreen } from './src/screens/ProfileEditScreen';
import { MarketplaceChatScreen } from './src/screens/MarketplaceChatScreen';
import { PremiumPlansScreen } from './src/screens/PremiumPlansScreen';
import { SponsorshipCheckoutScreen } from './src/screens/SponsorshipCheckoutScreen';
import type { UserProfile } from './src/types';

export default function App() {
  const [token, setToken] = useState('');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (activeToken?: string) => {
    const auth = activeToken ?? (await getStoredToken());
    setToken(auth);
    if (!auth) {
      setProfile(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiRequest<UserProfile>('/api/marketplace/profile/me', auth);
      setProfile(me);
    } catch {
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleTokenChange = async (nextToken: string) => {
    await setStoredToken(nextToken);
    setLoading(true);
    await loadProfile(nextToken);
  };

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator color="#10b981" />
      </View>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <AppNavigator
        token={token}
        profile={profile}
        onTokenChange={handleTokenChange}
        onProfileRefresh={() => loadProfile(token)}
        renderScreen={({ route, navigate, token: t, profile: p, onProfileRefresh }) => {
          switch (route) {
            case 'account_type':
              return (
                <AccountTypeScreen
                  token={t}
                  profile={p}
                  onProfileRefresh={onProfileRefresh}
                  onNext={(next) => navigate(next)}
                />
              );
            case 'otp_kyc':
              return (
                <OtpKycScreen
                  token={t}
                  profile={p}
                  onProfileRefresh={onProfileRefresh}
                  onGoChat={() => navigate('chat')}
                />
              );
            case 'profile_edit':
              return (
                <ProfileEditScreen
                  token={t}
                  profile={p}
                  onProfileRefresh={onProfileRefresh}
                  onGoVerify={() => navigate('otp_kyc')}
                />
              );
            case 'chat':
              return (
                <MarketplaceChatScreen
                  token={t}
                  profile={p}
                  onGoVerify={() => navigate('otp_kyc')}
                  onGoCheckout={() => navigate('checkout')}
                />
              );
            case 'premium':
              return <PremiumPlansScreen token={t} />;
            case 'checkout':
              return (
                <SponsorshipCheckoutScreen
                  token={t}
                  profile={p}
                  onGoVerify={() => navigate('otp_kyc')}
                />
              );
          }
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    backgroundColor: '#070d16',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
