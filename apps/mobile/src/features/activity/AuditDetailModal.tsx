// Audit detail modal showing metadata, HLC/opId, before/after diff table, and customer link.
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { formatDateTime, WALKIN_CUSTOMER_ID, type AuditItem } from '@khata/core';
import { Button } from '@/components/ui';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, radius, spacing } from '@/theme';
import { formatAuditValue, formatOrigin } from './format';

export type AuditDetailModalProps = {
  item: AuditItem | null;
  onClose: () => void;
};

export function AuditDetailModal({ item, onClose }: AuditDetailModalProps) {
  const t = useT();
  if (!item) return null;

  const before = item.before ?? {};
  const after = item.after ?? {};
  const diffKeys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
  const canOpenCustomer = Boolean(item.customerId && item.customerId !== WALKIN_CUSTOMER_ID);

  const openCustomer = () => {
    if (!item.customerId) return;
    const cid = item.customerId;
    onClose();
    router.push(routes.customer(cid));
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title} numberOfLines={2}>
              {item.summary}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close', 'Close')}
              onPress={onClose}
              hitSlop={12}
              style={styles.closeBtn}
            >
              <MaterialCommunityIcons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>{t('activity.action', 'Action')}</Text>
              <Text style={styles.metaValue}>{item.action}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>{t('activity.time', 'Time')}</Text>
              <Text style={styles.metaValue}>{formatDateTime(item.at)}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>{t('activity.device', 'Device')}</Text>
              <Text style={styles.metaValue}>{item.deviceName}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>{t('activity.origin', 'Origin')}</Text>
              <Text style={styles.metaValue}>{formatOrigin(item, t)}</Text>
            </View>

            <Text style={styles.techText}>
              {t('activity.hlc', 'HLC')}: {item.hlc}
            </Text>
            <Text style={styles.techText}>
              {t('activity.opId', 'Op ID')}: {item.opId ?? '-'}
            </Text>

            {diffKeys.length > 0 ? (
              <View style={styles.table}>
                <View style={styles.tableHeader}>
                  <Text style={[styles.colKey, styles.th]}> </Text>
                  <Text style={[styles.colVal, styles.th]}>{t('activity.before', 'Before')}</Text>
                  <Text style={[styles.colVal, styles.th]}>{t('activity.after', 'After')}</Text>
                </View>
                {diffKeys.map((k) => {
                  const bStr = formatAuditValue(k, before[k]);
                  const aStr = formatAuditValue(k, after[k]);
                  const changed = bStr !== aStr;
                  return (
                    <View key={k} style={styles.tableRow}>
                      <Text style={[styles.colKey, changed && styles.bold]} numberOfLines={2}>
                        {k}
                      </Text>
                      <Text style={[styles.colVal, changed && styles.bold]}>
                        {changed ? `${bStr} ->` : bStr}
                      </Text>
                      <Text style={[styles.colVal, changed && styles.bold]}>
                        {aStr}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.actions}>
            {canOpenCustomer ? (
              <Button label={t('activity.openCustomer', 'Open customer')} onPress={openCustomer} />
            ) : null}
            <Button label={t('common.close', 'Close')} variant="secondary" onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.55)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    maxHeight: '85%',
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    flex: 1,
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.text,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  scroll: {
    flexGrow: 0,
  },
  body: {
    gap: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  metaLabel: {
    fontSize: fontSize.sm,
    color: colors.muted,
  },
  metaValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  techText: {
    fontSize: 12,
    color: colors.muted,
  },
  table: {
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    padding: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tableRow: {
    flexDirection: 'row',
    padding: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.xs,
  },
  colKey: {
    flex: 1.1,
    fontSize: 13,
    color: colors.muted,
  },
  colVal: {
    flex: 1,
    fontSize: 13,
    color: colors.text,
  },
  th: {
    fontWeight: '700',
    color: colors.text,
  },
  bold: {
    fontWeight: '700',
    color: colors.text,
  },
  actions: {
    gap: spacing.sm,
  },
});
