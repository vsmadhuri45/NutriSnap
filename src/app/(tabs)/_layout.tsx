import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { StyleSheet, View } from 'react-native';

import { CameraIcon, ChartIcon, DumbbellIcon, HomeIcon, UserIcon } from '@/components/icons';
import { useTheme } from '@/hooks/use-theme';
import { useStore } from '@/lib/store';

export default function TabLayout() {
  const c = useTheme();
  const { state } = useStore();

  if (!state.user || !state.profile) return <Redirect href="/onboarding" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.text,
        tabBarInactiveTintColor: c.textTertiary,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarStyle: {
          backgroundColor: c.card,
          borderTopColor: c.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: 84,
          paddingTop: 8,
        },
        sceneStyle: { backgroundColor: c.background },
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: 'Today', tabBarIcon: ({ color }) => <HomeIcon color={String(color)} /> }}
      />
      <Tabs.Screen
        name="workout"
        options={{ title: 'Workout', tabBarIcon: ({ color }) => <DumbbellIcon color={String(color)} /> }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          title: 'Scan',
          tabBarIcon: ({ focused }) => (
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 26,
                marginTop: -18,
                backgroundColor: c.accent,
                alignItems: 'center',
                justifyContent: 'center',
                shadowColor: c.accent,
                shadowOpacity: focused ? 0.5 : 0.3,
                shadowRadius: 12,
                shadowOffset: { width: 0, height: 6 },
                elevation: 6,
              }}>
              <CameraIcon color={c.onAccent} size={26} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{ title: 'Progress', tabBarIcon: ({ color }) => <ChartIcon color={String(color)} /> }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: 'You', tabBarIcon: ({ color }) => <UserIcon color={String(color)} /> }}
      />
    </Tabs>
  );
}
