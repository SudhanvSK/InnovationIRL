// Stub (task C2). Has a dev "Skip setup" button so the app is usable before C2 lands.
import { Text } from 'react-native';
import { router } from 'expo-router';
import { Button, Screen } from '@/components/ui';
import { completeOnboarding } from '@/domain';
import { useT } from '@/i18n';
import { routes } from '@/routes';

export default function SetupScreen() {
  const t = useT();
  const skip = () => {
    completeOnboarding('Counter 1');
    router.replace(routes.home());
  };
  return (
    <Screen title={t('setup.title', 'Set up')} back={false}>
      <Text>TODO C2</Text>
      <Button label={t('setup.skipDev', 'Skip setup (dev)')} onPress={skip} />
    </Screen>
  );
}
