// Stub screen (task B11). Replace the body; keep the default export.
import { Text } from 'react-native';
import { Screen } from '@/components/ui';
import { useT } from '@/i18n';

export default function ConflictListScreen() {
  const t = useT();
  return (
    <Screen title={t('conflicts.title', 'Conflicts')}>
      <Text>TODO B11</Text>
    </Screen>
  );
}
