// Stub screen (task C9). Replace the body; keep the default export.
import { Text } from 'react-native';
import { Screen } from '@/components/ui';
import { useT } from '@/i18n';

export default function ProductListScreen() {
  const t = useT();
  return (
    <Screen title={t('products.title', 'Products')} back={false}>
      <Text>TODO C9</Text>
    </Screen>
  );
}
