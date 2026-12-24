import React, { useEffect, useState } from 'react';
import { SafeAreaView, StyleSheet } from 'react-native';
import { getStoredToken } from './src/api/client';
import { AppNavigator, AppRoute } from './src/navigation/AppNavigator';
import { UserProfile } from './src/types';

import AccountTypeScreen from './src/screens/AccountTypeScreen';
import ProfileEditScreen from './src/screens/ProfileEditScreen';
import OtpKycScreen from './src/screens/OtpKycScreen';
import VerificationUploadScreen from './src/screens/VerificationUploadScreen';
import MarketplaceChatScreen from './src/screens/MarketplaceChatScreen';
import PremiumPlansScreen from './src/screens/PremiumPlansScreen';
import SponsorshipCheckoutScreen from './src/screens/SponsorshipCheckoutScreen';

export default function App() {
  const [route, setRoute] = useState<AppRoute>('account_type');
  const [token, setToken] = useState<string>('');
  const [profile, setProfile] = useState<UserProfile>({});

  useEffect(() => {
    getStoredToken().then(setToken);
  }, []);

  const renderScreen = () => {
    switch (route) {
      case 'account_type':
        return (
          <AccountTypeScreen
            token={token}
            profile={profile}
            onSaved={(updated: UserProfile) => setProfile(updated)}
          />
        );
      case 'profile_edit':
        return (
          <ProfileEditScreen
            token={token}
            profile={profile}
            onSaved={(updated: UserProfile) => setProfile(updated)}
          />
        );
      case 'otp_kyc':
        return (
          <OtpKycScreen
            token={token}
            onGoUpload={() => setRoute('verification_upload')}
          />
        );
      case 'verification_upload':
        return <VerificationUploadScreen token={token} />;
      case 'marketplace_chat':
        return <MarketplaceChatScreen token={token} />;
      case 'premium_plans':
        return <PremiumPlansScreen token={token} />;
      case 'sponsorship_checkout':
        return <SponsorshipCheckoutScreen token={token} />;
      default:
        return null;
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <AppNavigator currentRoute={route} onNavigate={setRoute}>
        {renderScreen()}
      </AppNavigator>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#ffffff' },
});
