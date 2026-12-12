// Settings screen (task D9): shop profile, language, stock alerts, security, server, privacy, wipe.
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { Screen } from '@/components/ui';
import { useSettings } from '@/data';
import { useT } from '@/i18n';
import { ProfileAndStockSection } from './ProfileAndStockSection';
import { SecuritySection } from './SecuritySection';
import { ServerPrivacyDangerSection } from './ServerPrivacyDangerSection';

export default function SettingsScreen() {
  const t = useT();
  const settings = useSettings();

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.flex}
    >
      <Screen title={t('settings.title', 'Settings')}>
        <ProfileAndStockSection settings={settings} />
        <SecuritySection />
        <ServerPrivacyDangerSection />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
