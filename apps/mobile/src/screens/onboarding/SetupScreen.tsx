import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Button, Card, Chip, ErrorBanner, Screen, TextField, showToast } from '@/components/ui';
import { completeOnboarding, logSecurityEvent, registerDevice } from '@/domain';
import { setLanguage, useLanguage, useT, type Language } from '@/i18n';
import { routes } from '@/routes';
import { biometricAvailable, setBiometricEnabled } from '@/security/biometric';
import { setPin } from '@/security/pin';
import { useAppStore } from '@/state/appStore';
import { colors, fontSize, radius, spacing } from '@/theme';

const LANGUAGES: { code: Language; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'hi', label: 'हिन्दी' },
];

type Step = 1 | 2 | 3;

export default function SetupScreen() {
  const t = useT();
  const lang = useLanguage();

  const [step, setStep] = useState<Step>(1);

  // Step 1: Welcome
  const [deviceName, setDeviceName] = useState('Counter 1');
  const [deviceError, setDeviceError] = useState<string | null>(null);

  // Step 2: Connect
  const [serverUrl, setServerUrl] = useState(process.env.EXPO_PUBLIC_API_URL ?? '');
  const [shopCode, setShopCode] = useState(
    (process.env.EXPO_PUBLIC_DEFAULT_SHOP_CODE ?? 'DEV').toUpperCase(),
  );
  const [joinSecret, setJoinSecret] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  // Step 3: PIN & Biometric
  const [pin, setPinValue] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioEnabled, setBioEnabled] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void biometricAvailable().then((ok) => {
      if (active) setBioAvailable(ok);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleNextWelcome = () => {
    if (!deviceName.trim()) {
      setDeviceError(t('setup.deviceNameError', 'Enter a device name'));
      return;
    }
    setDeviceError(null);
    setStep(2);
  };

  const handleConnect = async () => {
    setConnectError(null);
    setConnecting(true);
    try {
      const res = await registerDevice({
        serverUrl: serverUrl.trim(),
        shopCode: shopCode.trim().toUpperCase(),
        joinSecret,
        deviceName: deviceName.trim() || 'Counter 1',
      });
      if (res.ok) {
        showToast(
          t('setup.connectedToast', 'Connected to {shopName}', { shopName: res.value.shopName }),
          'success',
        );
        setStep(3);
      } else {
        setConnectError(res.error.message);
      }
    } catch (e) {
      setConnectError(e instanceof Error ? e.message : t('setup.connectFailed', 'Connection failed'));
    } finally {
      setConnecting(false);
    }
  };

  const handleSkipConnect = () => {
    setConnectError(null);
    setStep(3);
  };

  const handleStart = async () => {
    setPinError(null);
    setConfirmError(null);

    if (!/^\d{4,6}$/.test(pin)) {
      setPinError(t('setup.pinInvalid', 'PIN must be 4 to 6 digits'));
      return;
    }
    if (pin !== confirmPin) {
      setConfirmError(t('setup.pinMismatch', 'PINs do not match'));
      return;
    }

    setSaving(true);
    try {
      await setPin(pin);
      logSecurityEvent('pin_set');
      await setBiometricEnabled(bioAvailable && bioEnabled);
      completeOnboarding(deviceName.trim() || 'Counter 1');
      useAppStore.getState().unlock();
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      router.replace(routes.home());
    } catch (e) {
      setPinError(e instanceof Error ? e.message : t('setup.pinSaveFailed', 'Could not save PIN'));
    } finally {
      setSaving(false);
    }
  };

  const footer =
    step === 1 ? (
      <Button label={t('setup.next', 'Next')} icon="chevron-right" onPress={handleNextWelcome} />
    ) : step === 2 ? (
      <View style={styles.footerCol}>
        <Button
          label={t('setup.connect', 'Connect')}
          icon="cloud-check"
          loading={connecting}
          onPress={() => void handleConnect()}
        />
        <Button
          label={t('setup.skipOffline', 'Skip, work offline')}
          variant="secondary"
          disabled={connecting}
          onPress={handleSkipConnect}
        />
      </View>
    ) : (
      <Button
        label={t('setup.start', 'Start')}
        icon="check"
        loading={saving}
        onPress={() => void handleStart()}
      />
    );

  return (
    <Screen title={t('setup.title', 'Set up KhataSetu')} back={false} scroll={false} footer={footer}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.stepWrap}>
            <Text style={styles.stepLabel}>
              {t('setup.stepProgress', 'Step {step} of 3', { step })}
            </Text>
            <View style={styles.stepBar}>
              {([1, 2, 3] as const).map((n) => (
                <View key={n} style={[styles.stepDot, n <= step && styles.stepDotActive]} />
              ))}
            </View>
          </View>

          {step === 1 ? (
            <Card style={styles.card}>
              <Text style={styles.heading}>{t('setup.welcomeTitle', 'Welcome to KhataSetu')}</Text>
              <Text style={styles.sub}>
                {t('setup.welcomeSub', 'Choose your language and name this counter phone.')}
              </Text>
              <Text style={styles.fieldLabel}>{t('setup.language', 'Language')}</Text>
              <View style={styles.langRow}>
                {LANGUAGES.map((item) => (
                  <Chip
                    key={item.code}
                    label={item.label}
                    selected={lang === item.code}
                    onPress={() => setLanguage(item.code)}
                  />
                ))}
              </View>
              <TextField
                label={t('setup.deviceName', 'Device name')}
                value={deviceName}
                onChangeText={(s) => {
                  setDeviceName(s);
                  if (deviceError) setDeviceError(null);
                }}
                placeholder={t('setup.deviceNamePlaceholder', 'Counter 1')}
                error={deviceError}
                maxLength={40}
              />
            </Card>
          ) : null}

          {step === 2 ? (
            <Card style={styles.card}>
              <Text style={styles.heading}>{t('setup.connectTitle', 'Connect to shop server')}</Text>
              <Text style={styles.sub}>
                {t('setup.connectSub', 'Sync across phones in your shop, or skip to work offline.')}
              </Text>
              <TextField
                label={t('setup.serverUrl', 'Server URL')}
                value={serverUrl}
                onChangeText={(s) => {
                  setServerUrl(s);
                  if (connectError) setConnectError(null);
                }}
                placeholder="https://..."
              />
              <TextField
                label={t('setup.shopCode', 'Shop code')}
                value={shopCode}
                onChangeText={(s) => {
                  setShopCode(s.toUpperCase());
                  if (connectError) setConnectError(null);
                }}
                placeholder="DEV"
                maxLength={20}
              />
              <TextField
                label={t('setup.joinSecret', 'Join secret')}
                value={joinSecret}
                onChangeText={(s) => {
                  setJoinSecret(s);
                  if (connectError) setConnectError(null);
                }}
                placeholder={t('setup.joinSecretPlaceholder', 'Enter join secret')}
                secureTextEntry
              />
              {connectError ? <ErrorBanner message={connectError} tone="danger" /> : null}
              <Button
                label={t('common.back', 'Back')}
                variant="ghost"
                disabled={connecting}
                onPress={() => setStep(1)}
              />
            </Card>
          ) : null}

          {step === 3 ? (
            <Card style={styles.card}>
              <Text style={styles.heading}>{t('setup.pinTitle', 'Protect your ledger')}</Text>
              <Text style={styles.sub}>
                {t('setup.pinSub', 'Create a 4 to 6 digit PIN to lock the app when idle.')}
              </Text>
              <TextField
                label={t('setup.enterPin', 'Enter PIN (4 to 6 digits)')}
                value={pin}
                onChangeText={(s) => {
                  setPinValue(s.replace(/\D/g, ''));
                  if (pinError) setPinError(null);
                }}
                placeholder="••••"
                keyboardType="number-pad"
                maxLength={6}
                secureTextEntry
                error={pinError}
              />
              <TextField
                label={t('setup.confirmPin', 'Confirm PIN')}
                value={confirmPin}
                onChangeText={(s) => {
                  setConfirmPin(s.replace(/\D/g, ''));
                  if (confirmError) setConfirmError(null);
                }}
                placeholder="••••"
                keyboardType="number-pad"
                maxLength={6}
                secureTextEntry
                error={confirmError}
              />
              {bioAvailable ? (
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>
                    {t('setup.unlockFingerprint', 'Unlock with fingerprint')}
                  </Text>
                  <Switch
                    value={bioEnabled}
                    onValueChange={setBioEnabled}
                    trackColor={{ false: colors.border, true: colors.primary }}
                    accessibilityLabel={t('setup.unlockFingerprint', 'Unlock with fingerprint')}
                  />
                </View>
              ) : null}
              <Button
                label={t('common.back', 'Back')}
                variant="ghost"
                disabled={saving}
                onPress={() => setStep(2)}
              />
            </Card>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.md },
  stepWrap: { gap: spacing.xs },
  stepLabel: { fontSize: fontSize.sm, fontWeight: '700', color: colors.muted },
  stepBar: { flexDirection: 'row', gap: spacing.sm },
  stepDot: { flex: 1, height: 6, borderRadius: radius, backgroundColor: colors.border },
  stepDotActive: { backgroundColor: colors.primary },
  card: { gap: spacing.md },
  heading: { fontSize: fontSize.xl, fontWeight: '700', color: colors.text },
  sub: { fontSize: fontSize.md, color: colors.muted },
  fieldLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  langRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  switchLabel: { flex: 1, fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  footerCol: { gap: spacing.sm },
});
