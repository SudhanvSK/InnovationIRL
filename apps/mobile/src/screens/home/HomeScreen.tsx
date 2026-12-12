// Stub screen (task C3). Replace the body; keep the default export.
import { Text } from 'react-native';
import { Screen } from '@/components/ui';
import { useT } from '@/i18n';

export default function HomeScreen() {
  const t = useT();
  return (
    <Screen title={t('home.title', 'Home')} back={false}>
      <Text>TODO C3</Text>
    </Screen>
  );
}
