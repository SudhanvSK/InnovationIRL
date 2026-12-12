// Stub (task C2): full-screen lock overlay rendered by app/_layout.tsx when useAppStore().locked.
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui';
import { useT } from '@/i18n';
import { useAppStore } from '@/state/appStore';
import { colors, fontSize, spacing } from '@/theme';

export default function LockScreen() {
  const t = useT();
  return (
    <View style={styles.overlay}>
      <Text style={styles.title}>{t('lock.title', 'Locked')}</Text>
      <Text>TODO C2</Text>
      <Button label={t('lock.unlock', 'Unlock')} onPress={() => useAppStore.getState().unlock()} />
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl },
  title: { fontSize: fontSize.xxl, fontWeight: '700', color: colors.text },
});
