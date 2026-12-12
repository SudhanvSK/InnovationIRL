// Stub screen (task C8). Replace the body; keep the default export.
import { Text } from 'react-native';
import { Screen } from '@/components/ui';
import { useT } from '@/i18n';

export default function AdjustBalanceScreen() {
  const t = useT();
  return (
    <Screen title={t('adjust.title', 'Adjust balance')}>
      <Text>TODO C8</Text>
    </Screen>
  );
}
