// Stub screen (task C4). Replace the body; keep the default export.
import { Text } from 'react-native';
import { Screen } from '@/components/ui';
import { useT } from '@/i18n';

export default function CustomerFormScreen() {
  const t = useT();
  return (
    <Screen title={t('customerForm.title', 'Customer')}>
      <Text>TODO C4</Text>
    </Screen>
  );
}
