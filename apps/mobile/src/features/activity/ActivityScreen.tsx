// Stub screen (task D8). Replace the body; keep the default export.
import { Text } from 'react-native';
import { Screen } from '@/components/ui';
import { useT } from '@/i18n';

export default function ActivityScreen() {
  const t = useT();
  return (
    <Screen title={t('activity.title', 'Activity')} back={false}>
      <Text>TODO D8</Text>
    </Screen>
  );
}
