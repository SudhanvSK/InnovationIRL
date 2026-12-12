// Stub screen (task C5). Replace the body; keep the default export.
import { Text } from 'react-native';
import { Screen } from '@/components/ui';
import { useT } from '@/i18n';

export default function NewSaleScreen() {
  const t = useT();
  return (
    <Screen title={t('sale.title', 'New sale')}>
      <Text>TODO C5</Text>
    </Screen>
  );
}
