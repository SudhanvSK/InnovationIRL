// Stub screen (task B10). Replace the body; keep the default export.
import { Text } from 'react-native';
import { Screen } from '@/components/ui';
import { useT } from '@/i18n';

export default function SyncScreen() {
  const t = useT();
  return (
    <Screen title={t('sync.title', 'Sync')}>
      <Text>TODO B10</Text>
    </Screen>
  );
}
