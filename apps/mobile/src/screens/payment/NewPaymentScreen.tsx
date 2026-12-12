// Stub screen (task C6). Replace the body; keep the default export.
import { Text } from 'react-native';
import { Screen } from '@/components/ui';
import { useT } from '@/i18n';

export default function NewPaymentScreen() {
  const t = useT();
  return (
    <Screen title={t('payment.title', 'Receive payment')}>
      <Text>TODO C6</Text>
    </Screen>
  );
}
