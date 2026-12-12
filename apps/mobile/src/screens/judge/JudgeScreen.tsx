import { useState } from 'react';
import { Alert, Platform, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { formatDateTime, type IntegrityReport, type SimulateKind, type StateSummary } from '@khata/core';
import { Button, Screen, showToast } from '@/components/ui';
import { useCustomers, useProducts, useSyncInfo } from '@/data';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import {
  dropNextAck,
  fetchServerSummary,
  getClockInfo,
  insertDevFixtures,
  rebuildProjections,
  replayLastBatch,
  resetDevice,
  runIntegrityCheck,
  setClockSkew,
  setFlaky,
  setForceOffline,
  simulateOtherCounter,
  syncNow,
} from '@/sync/judge';
import { colors, fontSize, radius, spacing } from '@/theme';
import { JudgeCard, KvRow, PickerChips } from './JudgeParts';

const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

function errMsg(e: unknown): string {
  return String(e instanceof Error ? e.message : e);
}

export default function JudgeScreen() {
  const t = useT();
  const syncInfo = useSyncInfo();
  const customers = useCustomers({ sort: 'recent' }).slice(0, 20);
  const products = useProducts().slice(0, 20);

  const [flaky, setFlakyState] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [syncResult, setSyncResult] = useState<string | null>(null);
  const [replayResult, setReplayResult] = useState<string | null>(null);
  const [simResult, setSimResult] = useState<string | null>(null);
  const [integrityReport, setIntegrityReport] = useState<IntegrityReport | null>(null);
  const [serverSummary, setServerSummary] = useState<StateSummary | null>(null);
  const [serverFetchNote, setServerFetchNote] = useState<string | null>(null);
  const [clockInfo, setClockInfo] = useState(() => getClockInfo());
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | undefined>(undefined);
  const [selectedProductId, setSelectedProductId] = useState<string | undefined>(undefined);

  const activeCustomerId = customers.some((c) => c.id === selectedCustomerId) ? selectedCustomerId : customers[0]?.id;
  const activeProductId = products.some((p) => p.id === selectedProductId) ? selectedProductId : products[0]?.id;

  const runAsync = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    try {
      await fn();
    } catch (e) {
      showToast(errMsg(e), 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const onToggleOffline = (on: boolean) => {
    setForceOffline(on);
  };

  const onToggleFlaky = (on: boolean) => {
    setFlakyState(on);
    setFlaky(on);
  };

  const onDropAck = () => {
    dropNextAck();
    showToast(t('judge.dropAckToast', 'Next acknowledgement will be lost'), 'info');
  };

  const onSyncNow = () =>
    runAsync('sync', async () => {
      const res = await syncNow();
      setSyncResult(res.message);
      showToast(res.message, res.ok ? 'success' : 'error');
    });

  const onReplay = (mode: 'same_batch' | 'new_batch') =>
    runAsync(`replay-${mode}`, async () => {
      const res = await replayLastBatch(mode);
      const summary = `${res.message} | replayed=${String(res.replayed)}, applied=${res.applied}, duplicates=${res.duplicates}`;
      setReplayResult(summary);
      showToast(res.message, res.ok ? 'success' : 'error');
    });

  const onSimulate = (kind: SimulateKind, amountPaise?: number) =>
    runAsync(`sim-${kind}`, async () => {
      const res = await simulateOtherCounter({
        kind,
        customerId: activeCustomerId,
        productId: activeProductId,
        amountPaise,
      });
      setSimResult(res.message);
      showToast(res.message, res.ok ? 'success' : 'error');
    });

  const onIntegrity = () => {
    try {
      const r = runIntegrityCheck();
      setIntegrityReport(r);
      showToast(r.ok ? t('judge.integrityOk', 'Integrity check passed') : t('judge.integrityBad', 'Mismatches found'), r.ok ? 'success' : 'error');
    } catch (e) {
      showToast(errMsg(e), 'error');
    }
  };

  const onFetchServer = () =>
    runAsync('server-summary', async () => {
      const summary = await fetchServerSummary();
      if (!summary) {
        setServerSummary(null);
        setServerFetchNote(t('judge.serverUnavailable', 'Server not reachable (offline or not connected)'));
        showToast(t('judge.serverUnavailable', 'Server not reachable (offline or not connected)'), 'info');
        return;
      }
      setServerFetchNote(null);
      setServerSummary(summary);
    });

  const onRebuild = () => {
    Alert.alert(
      t('judge.rebuildTitle', 'Rebuild from log?'),
      t('judge.rebuildMsg', 'Recomputes all local projections from the op log.'),
      [
        { text: t('common.cancel', 'Cancel'), style: 'cancel' },
        {
          text: t('judge.rebuildConfirm', 'Rebuild'),
          onPress: () => {
            try {
              const r = rebuildProjections();
              setIntegrityReport(r);
              showToast(t('judge.rebuildDone', 'Rebuilt from op log'), 'success');
            } catch (e) {
              showToast(errMsg(e), 'error');
            }
          },
        },
      ],
    );
  };

  const onSkew = (ms: number) => {
    try {
      setClockSkew(ms);
      setClockInfo(getClockInfo());
    } catch (e) {
      showToast(errMsg(e), 'error');
    }
  };

  const onFixtures = () => {
    try {
      insertDevFixtures();
      showToast(t('judge.fixturesDone', 'Fixtures added'), 'success');
    } catch (e) {
      showToast(errMsg(e), 'error');
    }
  };

  const onReset = () => {
    Alert.alert(
      t('judge.resetTitle', 'Reset this device?'),
      t('judge.resetMsg', 'All local data on this phone will be deleted.'),
      [
        { text: t('common.cancel', 'Cancel'), style: 'cancel' },
        {
          text: t('judge.continue', 'Continue'),
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              t('judge.resetFinalTitle', 'Confirm full device reset'),
              t('judge.resetFinalMsg', 'This clears the local database and device registration.'),
              [
                { text: t('common.cancel', 'Cancel'), style: 'cancel' },
                {
                  text: t('judge.reset', 'Reset'),
                  style: 'destructive',
                  onPress: () => {
                    void runAsync('reset', async () => {
                      await resetDevice();
                      showToast(t('judge.resetDone', 'Device reset'), 'success');
                    });
                  },
                },
              ],
            );
          },
        },
      ],
    );
  };

  const localShort = (integrityReport?.checksum ?? syncInfo.localChecksum ?? '').slice(0, 8) || '--';
  const serverShort = serverSummary?.checksum.value.slice(0, 8) ?? '--';
  const checksumMatches = Boolean(serverSummary && (integrityReport?.checksum ?? syncInfo.localChecksum) === serverSummary.checksum.value);

  return (
    <Screen title={t('judge.title', 'Judge panel')}>
      <JudgeCard title={t('judge.secNetwork', '1. Network')}>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>{t('judge.forceOffline', 'Force offline')}</Text>
          <Switch value={syncInfo.forceOffline} onValueChange={onToggleOffline} />
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>{t('judge.flakyNetwork', 'Flaky network')}</Text>
          <Switch value={flaky} onValueChange={onToggleFlaky} />
        </View>
        <KvRow label={t('judge.syncStatus', 'Status')} value={syncInfo.status} />
        <Button label={t('judge.dropNextAck', 'Drop next ack')} variant="secondary" onPress={onDropAck} />
      </JudgeCard>

      <JudgeCard title={t('judge.secSync', '2. Sync')}>
        <KvRow label={t('judge.pendingCount', 'Pending ops')} value={String(syncInfo.pendingCount)} />
        <KvRow
          label={t('judge.lastSync', 'Last sync')}
          value={syncInfo.lastSyncAt ? formatDateTime(syncInfo.lastSyncAt) : t('judge.never', 'Never')}
        />
        {syncResult ? <Text style={styles.resultText}>{syncResult}</Text> : null}
        <Button label={t('judge.syncNow', 'Sync now')} icon="sync" loading={busyKey === 'sync'} onPress={() => void onSyncNow()} />
        <Button label={t('judge.openSyncScreen', 'Open Sync screen')} variant="secondary" onPress={() => router.push(routes.sync())} />
      </JudgeCard>

      <JudgeCard title={t('judge.secIdempotency', '3. Idempotency')}>
        <Button
          label={t('judge.replaySame', 'Replay last batch (same packet)')}
          variant="secondary"
          loading={busyKey === 'replay-same_batch'}
          onPress={() => void onReplay('same_batch')}
        />
        <Button
          label={t('judge.replayNew', 'Replay as new batch')}
          variant="secondary"
          loading={busyKey === 'replay-new_batch'}
          onPress={() => void onReplay('new_batch')}
        />
        {replayResult ? <Text style={styles.resultText}>{replayResult}</Text> : null}
      </JudgeCard>

      <JudgeCard title={t('judge.secCounter', '4. Other counter')}>
        <PickerChips
          label={t('judge.pickCustomer', 'Customer')}
          items={customers.map((c) => ({ id: c.id, title: c.name }))}
          selectedId={activeCustomerId}
          onSelect={setSelectedCustomerId}
          emptyText={t('judge.noCustomers', 'No customers yet. Insert dev fixtures below.')}
        />
        <PickerChips
          label={t('judge.pickProduct', 'Product')}
          items={products.map((p) => ({ id: p.id, title: p.name }))}
          selectedId={activeProductId}
          onSelect={setSelectedProductId}
          emptyText={t('judge.noProducts', 'No products yet.')}
        />
        <Button
          label={t('judge.simEditPhone', 'Edit phone on Counter SIM')}
          variant="secondary"
          loading={busyKey === 'sim-edit_customer_phone'}
          onPress={() => void onSimulate('edit_customer_phone')}
        />
        <Button
          label={t('judge.simSale300', 'Add Rs 300 sale on Counter SIM')}
          variant="secondary"
          loading={busyKey === 'sim-add_sale'}
          onPress={() => void onSimulate('add_sale', 30000)}
        />
        <Button
          label={t('judge.simDupPay', 'Same payment on Counter SIM')}
          variant="secondary"
          loading={busyKey === 'sim-duplicate_payment'}
          onPress={() => void onSimulate('duplicate_payment')}
        />
        <Button
          label={t('judge.simSellUnit', 'Sell 1 unit on Counter SIM')}
          variant="secondary"
          loading={busyKey === 'sim-sell_product'}
          onPress={() => void onSimulate('sell_product')}
        />
        <Button
          label={t('judge.simVoidLast', 'Void last entry on Counter SIM')}
          variant="secondary"
          loading={busyKey === 'sim-void_last_entry'}
          onPress={() => void onSimulate('void_last_entry')}
        />
        {simResult ? <Text style={styles.resultText}>{simResult}</Text> : null}
      </JudgeCard>

      <JudgeCard title={t('judge.secIntegrity', '5. Integrity')}>
        <View style={styles.checksumBox}>
          <Text style={styles.mutedLabel}>{t('judge.localChecksum', 'Local checksum')}</Text>
          <Text style={styles.bigMono}>{localShort}</Text>
          {integrityReport ? (
            <Text style={styles.resultText}>
              {integrityReport.ok ? 'OK' : 'MISMATCH'} | mismatches={integrityReport.mismatches.length} | {integrityReport.durationMs} ms
            </Text>
          ) : null}
        </View>
        {serverSummary ? (
          <View style={styles.rowBetween}>
            <Text style={styles.resultText}>
              {t('judge.serverChecksum', 'Server')}: {serverShort}
            </Text>
            <View style={[styles.badge, { backgroundColor: checksumMatches ? '#DCFCE7' : '#FEE2E2' }]}>
              <Text style={[styles.badgeText, { color: checksumMatches ? colors.success : colors.danger }]}>
                {checksumMatches ? t('judge.match', 'MATCH') : t('judge.different', 'DIFFERENT')}
              </Text>
            </View>
          </View>
        ) : serverFetchNote ? (
          <Text style={styles.resultText}>{serverFetchNote}</Text>
        ) : null}
        <Button label={t('judge.runIntegrity', 'Run integrity check')} onPress={onIntegrity} />
        <Button
          label={t('judge.fetchServerChecksum', 'Fetch server checksum')}
          variant="secondary"
          loading={busyKey === 'server-summary'}
          onPress={() => void onFetchServer()}
        />
        <Button label={t('judge.rebuildLog', 'Rebuild from log')} variant="danger" onPress={onRebuild} />
      </JudgeCard>

      <JudgeCard title={t('judge.secClock', '6. Clock')}>
        <KvRow label={t('judge.deviceNow', 'Device now')} value={formatDateTime(clockInfo.deviceNow)} />
        <KvRow label={t('judge.correctedNow', 'Corrected now')} value={formatDateTime(clockInfo.correctedNow)} />
        <KvRow label={t('judge.offsetMs', 'Offset (ms)')} value={String(clockInfo.offsetMs)} />
        <KvRow label={t('judge.skewMs', 'Skew (ms)')} value={String(clockInfo.skewMs)} />
        <KvRow label={t('judge.lastHlc', 'Last HLC')} value={clockInfo.lastHlc || '--'} mono />
        <View style={styles.rowWrap}>
          <Button label={t('judge.skewPlus3h', 'Skew +3 h')} variant="secondary" onPress={() => onSkew(3 * 3600_000)} />
          <Button label={t('judge.skewMinus2d', 'Skew -2 days')} variant="secondary" onPress={() => onSkew(-2 * 86400_000)} />
          <Button label={t('judge.skewReset', 'Reset skew')} variant="secondary" onPress={() => onSkew(0)} />
        </View>
      </JudgeCard>

      <JudgeCard title={t('judge.secDevice', '7. Device')}>
        <KvRow label={t('judge.deviceId', 'Device ID')} value={syncInfo.deviceId} mono />
        <KvRow label={t('judge.deviceName', 'Name')} value={syncInfo.deviceName} />
        <KvRow label={t('judge.shop', 'Shop')} value={syncInfo.shopName ?? '--'} />
        <KvRow label={t('judge.serverUrl', 'Server URL')} value={syncInfo.serverUrl || '--'} />
        <Button label={t('judge.fixtures', 'Insert dev fixtures')} icon="database-plus" onPress={onFixtures} />
        <Button
          label={t('judge.resetDevice', 'Reset this device')}
          variant="danger"
          loading={busyKey === 'reset'}
          onPress={onReset}
        />
      </JudgeCard>
    </Screen>
  );
}

const styles = StyleSheet.create({
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchLabel: {
    fontSize: fontSize.md,
    color: colors.text,
  },
  resultText: {
    fontSize: fontSize.sm,
    color: colors.text,
  },
  mutedLabel: {
    fontSize: fontSize.sm,
    color: colors.muted,
  },
  checksumBox: {
    padding: spacing.md,
    borderRadius: radius,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  bigMono: {
    fontFamily: MONO,
    fontSize: fontSize.xxl,
    fontWeight: '700',
    color: colors.text,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  rowWrap: {
    gap: spacing.sm,
  },
});
