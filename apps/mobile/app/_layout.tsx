// Root layout: init gate, onboarding redirect, lock overlay, error boundary.
import { useEffect } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { Stack, router, useSegments, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { initApp, resetApp } from '@/app-init';
import { Button } from '@/components/ui';
import { t } from '@/i18n';
import { routes } from '@/routes';
import LockScreen from '@/screens/lock/LockScreen';
import { useAppStore } from '@/state/appStore';
import { colors, fontSize, spacing } from '@/theme';

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={styles.center}>
      <Text style={styles.title}>{t('error.title', 'Something went wrong')}</Text>
      <Text style={styles.message}>{error.message}</Text>
      <Button label={t('error.retry', 'Try again')} onPress={() => void retry()} />
    </View>
  );
}

function retryInit(): void {
  useAppStore.getState().reset();
  initApp().catch((e: unknown) => useAppStore.getState().setInitError(e instanceof Error ? e.message : String(e)));
}

/** Last resort when the local database cannot be opened (for example its key was lost): start this phone fresh. */
function confirmReset(): void {
  Alert.alert(
    t('error.resetTitle', 'Reset this device?'),
    t('error.resetMsg', 'All data on this phone is deleted. Data already synced stays on the server.'),
    [
      { text: t('common.cancel', 'Cancel'), style: 'cancel' },
      { text: t('error.resetConfirm', 'Reset'), style: 'destructive', onPress: () => void resetApp().catch(() => undefined) },
    ],
  );
}

export default function RootLayout() {
  const ready = useAppStore((s) => s.ready);
  const initError = useAppStore((s) => s.initError);
  const onboarded = useAppStore((s) => s.onboarded);
  const locked = useAppStore((s) => s.locked);
  const segments = useSegments();

  useEffect(() => {
    initApp().catch((e: unknown) => useAppStore.getState().setInitError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    if (ready && !onboarded && segments[0] !== 'setup') router.replace(routes.setup());
  }, [ready, onboarded, segments]);

  if (initError) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>{t('error.init', 'Could not start the app')}</Text>
        <Text style={styles.message}>{initError}</Text>
        <Button label={t('error.retry', 'Try again')} onPress={retryInit} />
        <Button label={t('error.resetDevice', 'Reset this device')} variant="danger" onPress={confirmReset} />
      </View>
    );
  }
  if (!ready) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }
  return (
    <View style={styles.fill}>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }} />
      {locked ? <LockScreen /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl, backgroundColor: colors.bg },
  title: { fontSize: fontSize.xl, fontWeight: '700', color: colors.text },
  message: { fontSize: fontSize.md, color: colors.muted, textAlign: 'center' },
});
