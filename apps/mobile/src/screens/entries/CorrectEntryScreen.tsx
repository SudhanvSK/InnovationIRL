// Stub screen (task C7). Replace the body; keep the default export.
import { Text } from 'react-native';
import { Screen } from '@/components/ui';
import { useT } from '@/i18n';

export default function CorrectEntryScreen() {
  const t = useT();
  return (
    <Screen title={t('correct.title', 'Correct entry')}>
      <Text>TODO C7</Text>
    </Screen>
  );
}
