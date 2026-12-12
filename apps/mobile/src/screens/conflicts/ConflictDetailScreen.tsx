import { Alert, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { formatDateTime, type ConflictAction } from '@khata/core';
import { Button, Screen, showToast } from '@/components/ui';
import { useConflict } from '@/data';
import { resolveConflict } from '@/domain';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, radius, spacing } from '@/theme';

function buttonVariant(tone: 'primary' | 'neutral' | 'danger'): 'primary' | 'secondary' | 'danger' {
  if (tone === 'primary') return 'primary';
  if (tone === 'danger') return 'danger';
  return 'secondary';
}

export default function ConflictDetailScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const conflict = useConflict(id ?? '');
  const { width } = useWindowDimensions();
  const sideBySide = width >= 600;

  if (!conflict) {
    return (
      <Screen title={t('conflict.title', 'Conflict')}>
        <Text style={styles.empty}>{t('conflict.notFound', 'Conflict not found.')}</Text>
      </Screen>
    );
  }

  const onAction = (action: ConflictAction, label: string) => {
    Alert.alert(
      t('conflict.confirmTitle', 'Resolve conflict?'),
      t('conflict.confirmMsg', 'Apply "{label}"?', { label }),
      [
        { text: t('common.cancel', 'Cancel'), style: 'cancel' },
        {
          text: label,
          onPress: () => {
            const res = resolveConflict({ conflictId: conflict.id, action });
            if (res.ok) {
              showToast(t('conflict.resolvedToast', 'Resolved'), 'success');
              if (router.canGoBack()) router.back();
              else router.replace(routes.conflicts());
            } else {
              showToast(res.error.message, 'error');
            }
          },
        },
      ],
    );
  };

  return (
    <Screen title={t('conflict.title', 'Conflict')}>
      <View style={styles.card}>
        <Text style={styles.title}>{conflict.title}</Text>
        <Text style={styles.desc}>{conflict.description}</Text>
        <Text style={styles.meta}>
          {conflict.kind} | {formatDateTime(conflict.detectedAt)}
        </Text>
      </View>

      <View style={[styles.versionsWrap, sideBySide && styles.versionsRow]}>
        {conflict.versions.map((v, idx) => (
          <View key={`${v.label}-${idx}`} style={[styles.card, sideBySide && styles.versionHalf]}>
            <Text style={styles.versionTitle}>{v.label}</Text>
            <Text style={styles.meta}>
              {v.deviceName} | {formatDateTime(v.at)}
            </Text>
            <View style={styles.fieldsList}>
              {v.fields.map((f, fIdx) => (
                <View key={`${f.label}-${fIdx}`} style={styles.fieldRow}>
                  <Text style={styles.fieldLabel}>{f.label}</Text>
                  <Text style={styles.fieldValue}>{f.value}</Text>
                </View>
              ))}
            </View>
          </View>
        ))}
      </View>

      {conflict.status === 'resolved' && conflict.resolution ? (
        <View style={[styles.card, styles.resolvedCard]}>
          <Text style={styles.versionTitle}>{t('conflict.resolvedTitle', 'Resolution')}</Text>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>{t('conflict.action', 'Action')}</Text>
            <Text style={styles.fieldValue}>{conflict.resolution.action}</Text>
          </View>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>{t('conflict.device', 'Device')}</Text>
            <Text style={styles.fieldValue}>{conflict.resolution.deviceName}</Text>
          </View>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>{t('conflict.time', 'Time')}</Text>
            <Text style={styles.fieldValue}>{formatDateTime(conflict.resolution.at)}</Text>
          </View>
        </View>
      ) : (
        <View style={styles.actions}>
          {conflict.actions.map((a) => (
            <Button
              key={a.action}
              label={a.label}
              variant={buttonVariant(a.tone)}
              onPress={() => onAction(a.action, a.label)}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  title: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.text,
  },
  desc: {
    fontSize: fontSize.md,
    color: colors.text,
  },
  meta: {
    fontSize: 12,
    color: colors.muted,
  },
  versionsWrap: {
    gap: spacing.md,
  },
  versionsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  versionHalf: {
    flex: 1,
  },
  versionTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  fieldsList: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
  fieldRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  fieldLabel: {
    fontSize: fontSize.sm,
    color: colors.muted,
  },
  fieldValue: {
    flexShrink: 1,
    textAlign: 'right',
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  resolvedCard: {
    borderColor: colors.success,
    backgroundColor: '#F0FDF4',
  },
  actions: {
    gap: spacing.sm,
  },
  empty: {
    padding: spacing.xl,
    textAlign: 'center',
    fontSize: fontSize.md,
    color: colors.muted,
  },
});
