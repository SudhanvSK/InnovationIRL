import type { ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useT } from '@/i18n';
import { colors } from '@/theme';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
const icon = (name: IconName) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <MaterialCommunityIcons name={name} color={typeof color === 'string' ? color : colors.muted} size={size} />;
  };

export default function TabsLayout() {
  const t = useT();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.primary, tabBarLabelStyle: { fontSize: 12 }, tabBarStyle: { height: 64, paddingBottom: 8 } }}>
      <Tabs.Screen name="index" options={{ title: t('tabs.home', 'Home'), tabBarIcon: icon('home') }} />
      <Tabs.Screen name="customers" options={{ title: t('tabs.customers', 'Customers'), tabBarIcon: icon('account-group') }} />
      <Tabs.Screen name="products" options={{ title: t('tabs.products', 'Products'), tabBarIcon: icon('package-variant') }} />
      <Tabs.Screen name="activity" options={{ title: t('tabs.activity', 'Activity'), tabBarIcon: icon('history') }} />
      <Tabs.Screen name="more" options={{ title: t('tabs.more', 'More'), tabBarIcon: icon('dots-horizontal') }} />
    </Tabs>
  );
}
