import { useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { formatDateTime, type OutboxItem, type SyncStatus } from '@khata/core';
import { Button, Screen, showToast } from '@/components/ui';
import { useOutbox, useSyncInfo } from '@/data';
import { useT } from '@/i18n';
import { getSyncLog, syncNow } from '@/sync/judge';
import { colors, fontSize, radius, spacing } from '@/theme';

const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

const STATUS_COLOR: Record<SyncStatus, string> = {
  offline: colors.muted,
  idle: colors.info,
  syncing: colors.primary,
  verified: colors.success,
  mismatch: colors.warning,
  error: colors.danger,
  unregistered: colors.muted,
};

function outboxTone(status: OutboxItem['status']): { bg: string; fg: string } {
  if (status === 'acked') return { bg: '#DCFCE7', fg: colors.success };
  if (status === 'rejected') return { bg: '#FEE2E2', fg: colors.danger };
  return { bg: '#FEF3C7', fg: colors.warning };
}

export default function SyncScreen() {
  const t = useT();
  const syncInfo = useSyncInfo();
  const outbox = useOutbox(100);
  const [syncing, setSyncing] = useState(false);
  const [logTick, setLogTick] = useState(0);

  const syncLog = useMemo(() => {
    void logTick;
    void syncInfo.lastSyncAt;
    void outbox.length;
    return getSyncLog(50);
  }, [logTick, syncInfo.lastSyncAt, outbox.length]);

  const localShort = syncInfo.localChecksum ? syncInfo.localChecksum.slice(0, 8) : '--';
  const serverShort = syncInfo.serverChecksum ? syncInfo.serverChecksum.slice(0, 8) : '--';
  const hasServer = Boolean(syncInfo.serverChecksum);
  const checksumMatch = hasServer && syncInfo.localChecksum === syncInfo.serverChecksum;

  const onSyncPress = async () => {
    setSyncing(true);
    try {
      const r = await syncNow();
      showToast(r.message, r.ok ? 'success' : 'error');
      setLogTick((n) => n + 1);
    } catch (e) {
      showToast(String(e instanceof Error ? e.message : e), 'error');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Screen title={t('sync.title', 'Sync')}>
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>{t('sync.statusTitle', 'Sync status')}</Text>
          <View style={[styles.chip, { backgroundColor: STATUS_COLOR[syncInfo.status] }]}>
            <Text style={styles.chipText}>{syncInfo.status.toUpperCase()}</Text>
          </View>
        </View>

        <View style={styles.kvGrid}>
          <KvRow label={t('sync.pending', 'Pending')} value={String(syncInfo.pendingCount)} />
          <KvRow label={t('sync.rejected', 'Rejected')} value={String(syncInfo.rejectedCount)} />
          <KvRow
            label={t('sync.lastSync', 'Last sync')}
            value={syncInfo.lastSyncAt ? formatDateTime(syncInfo.lastSyncAt) : t('sync.never', 'Never')}
          />
          <KvRow label={t('sync.cursor', 'Cursor')} value={String(syncInfo.cursor)} />
        </View>

        <View style={styles.checksumBox}>
          <View style={styles.checksumCol}>
            <Text style={styles.mutedLabel}>{t('sync.localChecksum', 'Local checksum')}</Text>
            <Text style={styles.mono}>{localShort}</Text>
          </View>
          <View style={styles.checksumCol}>
            <Text style={styles.mutedLabel}>{t('sync.serverChecksum', 'Server checksum')}</Text>
            <Text style={styles.mono}>{serverShort}</Text>
          </View>
          {hasServer ? (
            <View style={[styles.badge, { backgroundColor: checksumMatch ? '#DCFCE7' : '#FEE2E2' }]}>
              <Text style={[styles.badgeText, { color: checksumMatch ? colors.success : colors.danger }]}>
                {checksumMatch ? t('sync.match', 'MATCH') : t('sync.mismatch', 'MISMATCH')}
              </Text>
            </View>
          ) : null}
        </View>

        {syncInfo.lastError ? <Text style={styles.errorText}>{syncInfo.lastError}</Text> : null}

        <Button label={t('sync.syncNow', 'Sync now')} icon="sync" loading={syncing} onPress={() => void onSyncPress()} />
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t('sync.outboxTitle', 'Outbox ({count})', { count: outbox.length })}</Text>
        {outbox.length === 0 ? (
          <Text style={styles.emptyText}>{t('sync.outboxEmpty', 'No ops in outbox.')}</Text>
        ) : (
          outbox.map((item) => {
            const tone = outboxTone(item.status);
            return (
              <View key={item.opId} style={styles.listItem}>
                <View style={styles.rowBetween}>
                  <Text style={styles.itemTitle}>{item.type}</Text>
                  <View style={[styles.badge, { backgroundColor: tone.bg }]}>
                    <Text style={[styles.badgeText, { color: tone.fg }]}>
                      {item.status}
                      {item.rejectCode ? ` (${item.rejectCode})` : ''}
                    </Text>
                  </View>
                </View>
                <Text style={styles.itemBody}>{item.summary}</Text>
                <Text style={styles.metaText}>
                  {item.opId.slice(0, 8)} | {item.hlc}
                  {item.serverSeq !== null ? ` | #${item.serverSeq}` : ''}
                </Text>
              </View>
            );
          })
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t('sync.logTitle', 'Sync log')}</Text>
        {syncLog.length === 0 ? (
          <Text style={styles.emptyText}>{t('sync.logEmpty', 'No sync events recorded yet.')}</Text>
        ) : (
          syncLog.map((entry) => (
            <View key={entry.id} style={styles.listItem}>
              <Text style={styles.metaText}>{formatDateTime(entry.at)}</Text>
              <Text style={styles.itemBody}>{entry.summary}</Text>
            </View>
          ))
        )}
      </View>
    </Screen>
  );
}

function KvRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.kvRow}>
      <Text style={styles.mutedLabel}>{label}</Text>
      <Text style={styles.kvValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.text,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
  },
  chipText: {
    color: colors.primaryText,
    fontSize: 12,
    fontWeight: '700',
  },
  kvGrid: {
    gap: spacing.xs,
  },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mutedLabel: {
    fontSize: fontSize.sm,
    color: colors.muted,
  },
  kvValue: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  checksumBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: radius,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  checksumCol: {
    gap: 2,
  },
  mono: {
    fontFamily: MONO,
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.text,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  errorText: {
    fontSize: fontSize.sm,
    color: colors.danger,
  },
  listItem: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    gap: 4,
  },
  itemTitle: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
  },
  itemBody: {
    fontSize: fontSize.sm,
    color: colors.text,
  },
  metaText: {
    fontFamily: MONO,
    fontSize: 12,
    color: colors.muted,
  },
  emptyText: {
    fontSize: fontSize.sm,
    color: colors.muted,
  },
});
