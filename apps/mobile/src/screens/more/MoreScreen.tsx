// Stub (task C10) with the links everyone needs from the start.
import { router } from 'expo-router';
import { Screen, ListRow } from '@/components/ui';
import { useT } from '@/i18n';
import { routes } from '@/routes';

export default function MoreScreen() {
  const t = useT();
  return (
    <Screen title={t('more.title', 'More')} back={false}>
      <ListRow icon="gavel" title={t('more.judge', 'Judge panel')} onPress={() => router.push(routes.judge())} />
      <ListRow icon="sync" title={t('more.sync', 'Sync status')} onPress={() => router.push(routes.sync())} />
      <ListRow icon="cog" title={t('more.settings', 'Settings')} onPress={() => router.push(routes.settings())} />
      <ListRow icon="palette" title={t('more.kit', 'UI kit')} onPress={() => router.push(routes.kit())} />
    </Screen>
  );
}
