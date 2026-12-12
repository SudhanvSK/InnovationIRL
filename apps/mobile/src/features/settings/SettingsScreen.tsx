// Stub screen (task D9). Replace the body; keep the default export.
import { Text } from 'react-native';
import { Screen } from '@/components/ui';
import { useT } from '@/i18n';

export default function SettingsScreen() {
  const t = useT();
  return (
    <Screen title={t('settings.title', 'Settings')}>
      <Text>TODO D9</Text>
    </Screen>
  );
}
