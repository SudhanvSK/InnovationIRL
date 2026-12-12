// Stub screen (task C1). Replace the body; keep the default export.
import { Text } from 'react-native';
import { Screen } from '@/components/ui';
import { useT } from '@/i18n';

export default function KitPreviewScreen() {
  const t = useT();
  return (
    <Screen title={t('kit.title', 'UI kit')}>
      <Text>TODO C1</Text>
    </Screen>
  );
}
