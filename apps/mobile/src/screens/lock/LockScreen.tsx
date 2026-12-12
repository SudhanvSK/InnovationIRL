import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Button } from '@/components/ui';
import { useSettings } from '@/data';
import { logSecurityEvent } from '@/domain';
import { useT } from '@/i18n';
import { authenticateBiometric, biometricAvailable, getBiometricEnabled } from '@/security/biometric';
import { getLockoutRemainingMs, getPinLength, verifyPin } from '@/security/pin';
import { useAppStore } from '@/state/appStore';
import { colors, fontSize, radius, spacing } from '@/theme';

const KEYPAD_ROWS: ('1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '0' | 'bio' | 'back')[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['bio', '0', 'back'],
];

export default function LockScreen() {
  const t = useT();
  const settings = useSettings();
  const shopName = settings.shopName || 'KhataSetu';

  const [pinLen, setPinLen] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [digits, setDigits] = useState('');
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [bioReady, setBioReady] = useState(false);

  const bioPrompt = t('lock.biometricPrompt', 'Unlock {shopName}', { shopName });
  const bioPromptedRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      const [len, lockMs, bioPref, bioAvail] = await Promise.all([
        getPinLength(),
        getLockoutRemainingMs(),
        getBiometricEnabled(),
        biometricAvailable(),
      ]);
      if (!active) return;
      setPinLen(len);
      if (lockMs > 0) {
        const now = Date.now();
        setNowMs(now);
        setLockedUntil(now + lockMs);
      }
      setBioReady(bioPref && bioAvail);
      setLoaded(true);
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!bioReady || bioPromptedRef.current) return;
    bioPromptedRef.current = true;
    let active = true;
    void authenticateBiometric(bioPrompt).then((ok) => {
      if (active && ok) {
        logSecurityEvent('biometric_unlock');
        useAppStore.getState().unlock();
      }
    });
    return () => {
      active = false;
    };
  }, [bioReady, bioPrompt]);

  useEffect(() => {
    if (lockedUntil <= Date.now()) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= lockedUntil) {
        setLockedUntil(0);
        setErrorMsg(null);
      }
    }, 250);
    return () => clearInterval(timer);
  }, [lockedUntil]);

  const lockoutRemainingMs = Math.max(0, lockedUntil - nowMs);
  const isLockedOut = lockoutRemainingMs > 0;
  const lockoutSeconds = Math.ceil(lockoutRemainingMs / 1000);

  const handleBiometricPress = async () => {
    if (!bioReady || checking) return;
    const ok = await authenticateBiometric(
      t('lock.biometricPrompt', 'Unlock {shopName}', { shopName }),
    );
    if (mountedRef.current && ok) {
      logSecurityEvent('biometric_unlock');
      useAppStore.getState().unlock();
    }
  };

  const submitPin = async (pin: string) => {
    setChecking(true);
    await new Promise((r) => setTimeout(r, 0));
    try {
      const res = await verifyPin(pin);
      if (!mountedRef.current) return;
      if (res.ok) {
        logSecurityEvent('unlock');
        useAppStore.getState().unlock();
        return;
      }
      setDigits('');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (res.lockedForMs > 0) {
        const now = Date.now();
        setNowMs(now);
        setLockedUntil(now + res.lockedForMs);
        logSecurityEvent('unlock_failed', 'lockout');
      } else {
        setErrorMsg(t('lock.wrongPin', 'Wrong PIN. {count} tries left', { count: res.attemptsLeft }));
        logSecurityEvent('unlock_failed', `${res.attemptsLeft} tries left`);
      }
    } finally {
      if (mountedRef.current) setChecking(false);
    }
  };

  const handleDigit = (d: string) => {
    if (checking || isLockedOut || pinLen === null) return;
    if (digits.length >= pinLen) return;
    const next = digits + d;
    setDigits(next);
    setErrorMsg(null);
    if (next.length === pinLen) {
      void submitPin(next);
    }
  };

  const handleBackspace = () => {
    if (checking || isLockedOut || digits.length === 0) return;
    setDigits((prev) => prev.slice(0, -1));
  };

  const dotCount = pinLen ?? 4;

  return (
    <SafeAreaView style={styles.overlay} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <View style={styles.lockIcon}>
          <MaterialCommunityIcons
            name="lock"
            size={28}
            color={colors.primary}
            accessibilityLabel={t('lock.title', 'Locked')}
          />
        </View>
        <Text style={styles.shop} numberOfLines={1}>
          {shopName}
        </Text>
        <Text style={styles.subtitle}>{t('lock.enterPin', 'Enter PIN to unlock')}</Text>
      </View>

      {!loaded ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : pinLen === null ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{t('lock.noPin', 'No PIN is set on this device.')}</Text>
          <Button
            label={t('lock.unlock', 'Unlock')}
            onPress={() => {
              logSecurityEvent('unlock', 'no_pin');
              useAppStore.getState().unlock();
            }}
          />
        </View>
      ) : (
        <>
          <View style={styles.dotsSection}>
            <View
              style={styles.dotsRow}
              accessibilityLabel={t('lock.pinDots', '{entered} of {total} digits entered', {
                entered: digits.length,
                total: dotCount,
              })}
            >
              {Array.from({ length: dotCount }, (_, i) => (
                <View key={i} style={[styles.dot, i < digits.length && styles.dotFilled]} />
              ))}
            </View>
            <View style={styles.statusSlot}>
              {isLockedOut ? (
                <Text style={styles.errorText}>
                  {t('lock.lockedCountdown', 'Try again in {seconds} s', { seconds: lockoutSeconds })}
                </Text>
              ) : errorMsg ? (
                <Text style={styles.errorText}>{errorMsg}</Text>
              ) : checking ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : null}
            </View>
          </View>

          <View style={styles.keypad}>
            {KEYPAD_ROWS.map((row, rowIdx) => (
              <View key={rowIdx} style={styles.keyRow}>
                {row.map((key) => {
                  if (key === 'bio') {
                    if (!bioReady) {
                      return <View key="bio-empty" style={styles.keySpacer} />;
                    }
                    return (
                      <Pressable
                        key="bio"
                        accessibilityRole="button"
                        accessibilityLabel={t('lock.useFingerprint', 'Unlock with fingerprint')}
                        disabled={checking}
                        onPress={() => void handleBiometricPress()}
                        style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
                      >
                        <MaterialCommunityIcons
                          name="fingerprint"
                          size={32}
                          color={colors.primary}
                          accessibilityLabel={t('lock.useFingerprint', 'Unlock with fingerprint')}
                        />
                      </Pressable>
                    );
                  }
                  if (key === 'back') {
                    const backDisabled = checking || isLockedOut || digits.length === 0;
                    return (
                      <Pressable
                        key="back"
                        accessibilityRole="button"
                        accessibilityLabel={t('lock.backspace', 'Backspace')}
                        disabled={backDisabled}
                        onPress={handleBackspace}
                        style={({ pressed }) => [
                          styles.key,
                          backDisabled && styles.keyDisabled,
                          pressed && styles.keyPressed,
                        ]}
                      >
                        <MaterialCommunityIcons
                          name="backspace-outline"
                          size={28}
                          color={colors.text}
                          accessibilityLabel={t('lock.backspace', 'Backspace')}
                        />
                      </Pressable>
                    );
                  }
                  const digitDisabled = checking || isLockedOut;
                  return (
                    <Pressable
                      key={key}
                      accessibilityRole="button"
                      accessibilityLabel={key}
                      disabled={digitDisabled}
                      onPress={() => handleDigit(key)}
                      style={({ pressed }) => [
                        styles.key,
                        digitDisabled && styles.keyDisabled,
                        pressed && styles.keyPressed,
                      ]}
                    >
                      <Text style={styles.keyText}>{key}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bg,
    justifyContent: 'space-between',
    padding: spacing.lg,
  },
  header: { alignItems: 'center', gap: spacing.xs, paddingTop: spacing.lg },
  lockIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  shop: { fontSize: fontSize.xxl, fontWeight: '700', color: colors.text, textAlign: 'center' },
  subtitle: { fontSize: fontSize.md, color: colors.muted },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  dotsSection: { alignItems: 'center', gap: spacing.md },
  dotsRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: 'transparent',
  },
  dotFilled: { backgroundColor: colors.primary },
  statusSlot: { minHeight: 28, alignItems: 'center', justifyContent: 'center' },
  errorText: { fontSize: fontSize.md, fontWeight: '600', color: colors.danger, textAlign: 'center' },
  keypad: { gap: spacing.sm, paddingBottom: spacing.sm },
  keyRow: { flexDirection: 'row', gap: spacing.sm },
  key: {
    flex: 1,
    minHeight: 72,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keySpacer: { flex: 1, minHeight: 72 },
  keyPressed: { backgroundColor: colors.bg, opacity: 0.75 },
  keyDisabled: { opacity: 0.45 },
  keyText: { fontSize: fontSize.xxl, fontWeight: '700', color: colors.text },
});
