import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export type AppRoute =
  | 'account_type'
  | 'profile_edit'
  | 'otp_kyc'
  | 'verification_upload'
  | 'marketplace_chat'
  | 'premium_plans'
  | 'sponsorship_checkout';

export const TABS: { key: AppRoute; label: string }[] = [
  { key: 'account_type', label: 'الحساب' },
  { key: 'profile_edit', label: 'الملف' },
  { key: 'otp_kyc', label: 'التحقق' },
  { key: 'verification_upload', label: 'الوثائق' },
  { key: 'marketplace_chat', label: 'الدردشة' },
  { key: 'premium_plans', label: 'الباقات' },
  { key: 'sponsorship_checkout', label: 'الدفع' },
];

interface AppNavigatorProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  children: React.ReactNode;
}

export function AppNavigator({
  currentRoute,
  onNavigate,
  children,
}: AppNavigatorProps) {
  return (
    <View style={styles.container}>
      <View style={styles.content}>{children}</View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabBar}
      >
        {TABS.map((tab) => {
          const active = tab.key === currentRoute;
          return (
            <Pressable
              key={tab.key}
              onPress={() => onNavigate(tab.key)}
              style={[styles.tab, active && styles.activeTab]}
            >
              <Text style={[styles.tabText, active && styles.activeTabText]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    backgroundColor: '#ffffff',
  },
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#f3f4f6',
  },
  activeTab: {
    backgroundColor: '#111827',
  },
  tabText: {
    fontSize: 13,
    color: '#111827',
  },
  activeTabText: {
    color: '#ffffff',
    fontWeight: '600',
  },
});
