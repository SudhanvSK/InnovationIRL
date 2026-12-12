// Stub (task B9) with the dev buttons everyone needs from the start.
import { Alert, Text } from 'react-native';
import { Button, Screen, showToast } from '@/components/ui';
import { useT } from '@/i18n';
import { insertDevFixtures, resetDevice } from '@/sync/judge';

export default function JudgeScreen() {
  const t = useT();
  const onFixtures = () => {
    try {
      insertDevFixtures();
      showToast(t('judge.fixturesDone', 'Dev fixtures inserted'), 'success');
    } catch (e) {
      showToast(String(e instanceof Error ? e.message : e), 'error');
    }
  };
  const onReset = () => {
    Alert.alert(t('judge.resetTitle', 'Reset this device?'), t('judge.resetMsg', 'All local data on this phone is deleted.'), [
      { text: t('common.cancel', 'Cancel'), style: 'cancel' },
      {
        text: t('judge.reset', 'Reset'),
        style: 'destructive',
        onPress: () => {
          resetDevice().catch((e: unknown) => showToast(String(e instanceof Error ? e.message : e), 'error'));
        },
      },
    ]);
  };
  return (
    <Screen title={t('judge.title', 'Judge panel')}>
      <Text>TODO B9</Text>
      <Button label={t('judge.fixtures', 'Insert dev fixtures')} icon="database-plus" onPress={onFixtures} />
      <Button label={t('judge.resetDevice', 'Reset this device')} variant="danger" onPress={onReset} />
    </Screen>
  );
}
