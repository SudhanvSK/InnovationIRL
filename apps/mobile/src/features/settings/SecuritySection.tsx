// Settings section 4: Change PIN modal, biometric toggle, and manual lock button (task D9).
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Switch, Text, View } from 'react-native';
import { Button, Card, SectionHeader, TextField, showToast } from '@/components/ui';
import { logSecurityEvent } from '@/domain';
import { useT } from '@/i18n';
import { biometricAvailable, getBiometricEnabled, setBiometricEnabled } from '@/security/biometric';
import { changePin } from '@/security/pin';
import { useAppStore } from '@/state/appStore';
import { colors, fontSize, radius, spacing } from '@/theme';

export function SecuritySection() {
  const t = useT();
  const [bioSupported, setBioSupported] = useState(false);
  const [bioEnabled, setBioEnabled] = useState(false);

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [savingPin, setSavingPin] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const avail = await biometricAvailable();
      const enabled = avail ? await getBiometricEnabled() : false;
      if (active) {
        setBioSupported(avail);
        setBioEnabled(enabled);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const onToggleBio = async (next: boolean) => {
    setBioEnabled(next);
    await setBiometricEnabled(next);
  };

  const closeModal = () => {
    setPinModalOpen(false);
    setOldPin('');
    setNewPin('');
    setConfirmPin('');
    setPinError(null);
  };

  const onSavePin = async () => {
    if (!/^\d{4,6}$/.test(newPin)) {
      setPinError(t('setup.pinInvalid', 'PIN must be 4 to 6 digits'));
      return;
    }
    if (newPin !== confirmPin) {
      setPinError(t('settings.pinMismatch', 'PINs do not match'));
      return;
    }
    setSavingPin(true);
    try {
      const changed = await changePin(oldPin, newPin);
      if (!changed) {
        setPinError(t('settings.wrongOldPin', 'Old PIN is wrong'));
        return;
      }
      logSecurityEvent('pin_changed');
      closeModal();
      showToast(t('settings.pinChangedToast', 'PIN updated'), 'success');
    } finally {
      setSavingPin(false);
    }
  };

  const onLockNow = () => {
    logSecurityEvent('locked', 'manual');
    useAppStore.getState().lock();
  };

  return (
    <>
      <SectionHeader title={t('settings.securitySection', 'Security')} />
      <Card style={styles.card}>
        <Button
          label={t('settings.changePin', 'Change PIN')}
          variant="secondary"
          icon="lock"
          onPress={() => setPinModalOpen(true)}
        />

        {bioSupported ? (
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>
              {t('settings.biometric', 'Unlock with fingerprint')}
            </Text>
            <Switch
              value={bioEnabled}
              onValueChange={(v) => void onToggleBio(v)}
              accessibilityLabel={t('settings.biometric', 'Unlock with fingerprint')}
            />
          </View>
        ) : null}

        <Button
          label={t('settings.lockNow', 'Lock now')}
          variant="secondary"
          icon="lock"
          onPress={onLockNow}
        />
      </Card>

      <Modal visible={pinModalOpen} transparent animationType="fade" onRequestClose={closeModal}>
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('settings.changePin', 'Change PIN')}</Text>
            <TextField
              label={t('settings.oldPin', 'Old PIN')}
              value={oldPin}
              onChangeText={setOldPin}
              keyboardType="number-pad"
              maxLength={6}
              secureTextEntry
            />
            <TextField
              label={t('settings.newPin', 'New PIN')}
              value={newPin}
              onChangeText={setNewPin}
              keyboardType="number-pad"
              maxLength={6}
              secureTextEntry
            />
            <TextField
              label={t('settings.confirmPin', 'Confirm PIN')}
              value={confirmPin}
              onChangeText={setConfirmPin}
              keyboardType="number-pad"
              maxLength={6}
              secureTextEntry
              error={pinError}
            />
            <View style={styles.modalActions}>
              <View style={styles.flex}>
                <Button
                  label={t('common.cancel', 'Cancel')}
                  variant="secondary"
                  onPress={closeModal}
                />
              </View>
              <View style={styles.flex}>
                <Button
                  label={t('common.save', 'Save')}
                  loading={savingPin}
                  onPress={() => void onSavePin()}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  switchLabel: { flex: 1, fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(17, 24, 39, 0.55)',
  },
  modalCard: {
    backgroundColor: colors.card,
    borderRadius: radius,
    padding: spacing.xl,
    gap: spacing.md,
  },
  modalTitle: { fontSize: fontSize.xl, fontWeight: '700', color: colors.text },
  modalActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs },
  flex: { flex: 1 },
});
