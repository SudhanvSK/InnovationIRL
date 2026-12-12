// Stub screen (task D6). Replace the body; keep the default export.
import { Text } from 'react-native';
import { Screen } from '@/components/ui';
import { useT } from '@/i18n';

export default function ReminderComposerScreen() {
  const t = useT();
  return (
    <Screen title={t('reminder.title', 'Reminder')}>
      <Text>TODO D6</Text>
    </Screen>
  );
}
