// Settings sections 5-7: Server & sync, Privacy info, and 2-step Wipe Danger zone (task D9).
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorBanner,
  KeyValueRow,
  SectionHeader,
  TextField,
  showToast,
} from '@/components/ui';
import { useSyncInfo } from '@/data';
import { getPrivacyInfo, registerDevice, setServerUrl, wipeLocalData } from '@/domain';
import { useT } from '@/i18n';
import { hasPin } from '@/security/pin';
import { colors, fontSize, radius, spacing } from '@/theme';

export function ServerPrivacyDangerSection() {
  const t = useT();
  const syncInfo = useSyncInfo();
  const privacy = getPrivacyInfo();

  const [url, setUrl] = useState(syncInfo.serverUrl);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [shopCode, setShopCode] = useState('');
  const [joinSecret, setJoinSecret] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [pinConfigured, setPinConfigured] = useState(privacy.pinSet);

  const [confirmStep1, setConfirmStep1] = useState(false);
  const [confirmStep2, setConfirmStep2] = useState(false);
  const [wipeText, setWipeText] = useState('');
  const [wiping, setWiping] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const exists = await hasPin();
      if (active) setPinConfigured(privacy.pinSet || exists);
    })();
    return () => {
      active = false;
    };
  }, [privacy.pinSet]);

  const isHttps = url.trim().startsWith('https://');

  const onSaveUrl = () => {
    const r = setServerUrl(url);
    if (!r.ok) {
      setUrlError(r.error.message);
      return;
    }
    setUrlError(null);
    showToast(t('settings.savedToast', 'Settings saved'), 'success');
  };

  const onConnect = async () => {
    setConnecting(true);
    try {
      const r = await registerDevice({
        serverUrl: url.trim(),
        shopCode: shopCode.trim(),
        joinSecret: joinSecret.trim(),
        deviceName: syncInfo.deviceName,
      });
      if (!r.ok) {
        showToast(r.error.message, 'error');
        return;
      }
      showToast(t('settings.connectedToast', 'Connected to {shop}', { shop: r.value.shopName }), 'success');
    } finally {
      setConnecting(false);
    }
  };

  const onWipeConfirm = async () => {
    setWiping(true);
    try {
      await wipeLocalData();
      setConfirmStep2(false);
      setWipeText('');
      router.replace('/setup');
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('common.error', 'Something went wrong'), 'error');
    } finally {
      setWiping(false);
    }
  };

  return (
    <>
      <SectionHeader
        title={t('settings.serverSection', 'Server and sync')}
        right={
          <Badge
            label={isHttps ? t('settings.httpsBadge', 'Encrypted (HTTPS)') : t('settings.lanBadge', 'Not encrypted (LAN)')}
            tone={isHttps ? 'success' : 'danger'}
          />
        }
      />
      <Card style={styles.card}>
        {syncInfo.shopName ? (
          <KeyValueRow label={t('settings.shopName', 'Shop name')} value={syncInfo.shopName} />
        ) : null}
        <KeyValueRow label={t('settings.deviceName', 'Device name')} value={syncInfo.deviceName} />
        <KeyValueRow label={t('settings.deviceId', 'Device ID')} value={syncInfo.deviceId} />

        <TextField
          label={t('settings.serverUrl', 'Server URL')}
          value={url}
          onChangeText={setUrl}
          error={urlError}
        />
        <Button label={t('settings.updateUrl', 'Save URL')} variant="secondary" onPress={onSaveUrl} />

        {!syncInfo.registered ? (
          <View style={styles.registerBox}>
            <TextField
              label={t('settings.shopCode', 'Shop code')}
              value={shopCode}
              onChangeText={setShopCode}
              placeholder="DEMO"
            />
            <TextField
              label={t('settings.joinSecret', 'Join secret')}
              value={joinSecret}
              onChangeText={setJoinSecret}
              secureTextEntry
            />
            <Button
              label={t('settings.connect', 'Connect')}
              loading={connecting}
              onPress={() => void onConnect()}
            />
          </View>
        ) : null}
      </Card>

      <SectionHeader title={t('settings.privacySection', 'Privacy')} />
      <Card style={styles.card}>
        <KeyValueRow
          label="DB"
          value={
            privacy.dbEncrypted
              ? t('settings.privacyDbEncrypted', 'Encrypted (SQLCipher {version})', {
                  version: privacy.cipherVersion ?? '',
                })
              : t('settings.privacyDbExpoGo', 'Not active (Expo Go)')
          }
        />
        <KeyValueRow
          label={t('settings.privacyTokenStored', 'Device token in secure storage')}
          value={privacy.tokenStored ? t('common.yes', 'Yes') : t('common.no', 'No')}
        />
        <KeyValueRow
          label={t('settings.privacyPinSet', 'App PIN set')}
          value={pinConfigured ? t('common.yes', 'Yes') : t('common.no', 'No')}
        />
        <KeyValueRow
          label={t('settings.privacyHttps', 'Server uses HTTPS')}
          value={privacy.serverHttps ? t('common.yes', 'Yes') : t('common.no', 'No')}
        />
        <Text style={styles.privacyNote}>
          {t('settings.privacyReminders', "Reminders include only that customer's entries.")}
        </Text>
        <Text style={styles.privacyNote}>
          {t('settings.privacyNoServerPii', 'The server log never stores names or phone numbers.')}
        </Text>
      </Card>

      <SectionHeader title={t('settings.dangerZone', 'Danger zone')} />
      <Card style={styles.card}>
        {syncInfo.pendingCount > 0 ? (
          <ErrorBanner
            tone="warning"
            message={t('settings.wipePendingWarning', '{count} changes are not synced yet and will be lost.', {
              count: syncInfo.pendingCount,
            })}
          />
        ) : null}
        <Button
          label={t('settings.wipeButton', 'Wipe this phone')}
          variant="danger"
          onPress={() => setConfirmStep1(true)}
        />
      </Card>

      <ConfirmDialog
        visible={confirmStep1}
        title={t('settings.wipeConfirmTitle', 'Wipe shop data?')}
        message={t(
          'settings.wipeConfirmMessage',
          'This deletes all shop data on this phone. Data already synced stays on the server.',
        )}
        confirmLabel={t('common.continue', 'Continue')}
        tone="danger"
        onCancel={() => setConfirmStep1(false)}
        onConfirm={() => {
          setConfirmStep1(false);
          setWipeText('');
          setConfirmStep2(true);
        }}
      />

      <Modal
        visible={confirmStep2}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmStep2(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('settings.wipeTypeConfirm', 'Type WIPE to confirm')}</Text>
            <TextField
              label={t('settings.wipeTypeConfirm', 'Type WIPE to confirm')}
              value={wipeText}
              onChangeText={setWipeText}
              placeholder={t('settings.wipePlaceholder', 'WIPE')}
            />
            <View style={styles.modalActions}>
              <View style={styles.flex}>
                <Button
                  label={t('common.cancel', 'Cancel')}
                  variant="secondary"
                  onPress={() => setConfirmStep2(false)}
                />
              </View>
              <View style={styles.flex}>
                <Button
                  label={t('settings.wipeButton', 'Wipe this phone')}
                  variant="danger"
                  disabled={wipeText.trim() !== 'WIPE'}
                  loading={wiping}
                  onPress={() => void onWipeConfirm()}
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
  registerBox: {
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.md,
  },
  privacyNote: { fontSize: fontSize.sm, color: colors.muted },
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
