// Stub screen (task D7). Replace the body; keep the default export.
import { Text } from 'react-native';
import { Screen } from '@/components/ui';
import { useT } from '@/i18n';

export default function SummariesScreen() {
  const t = useT();
  return (
    <Screen title={t('summaries.title', 'Summaries')}>
      <Text>TODO D7</Text>
    </Screen>
  );
}
