import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { formatDateTime, type ConflictView } from '@khata/core';
import { Screen } from '@/components/ui';
import { useConflicts } from '@/data';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, minTouch, radius, spacing } from '@/theme';

export default function ConflictListScreen() {
  const t = useT();
  const [tab, setTab] = useState<'open' | 'resolved'>('open');
  const conflicts = useConflicts(tab);

  const renderItem = ({ item }: { item: ConflictView }) => (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(routes.conflict(item.id))}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.rowBetween}>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {item.title}
        </Text>
        <View style={[styles.badge, item.status === 'open' ? styles.badgeOpen : styles.badgeResolved]}>
          <Text style={[styles.badgeText, { color: item.status === 'open' ? colors.warning : colors.success }]}>
            {item.kind}
          </Text>
        </View>
      </View>
      <Text style={styles.desc} numberOfLines={2}>
        {item.description}
      </Text>
      <Text style={styles.meta}>{formatDateTime(item.detectedAt)}</Text>
    </Pressable>
  );

  return (
    <Screen title={t('conflicts.title', 'Conflicts')} scroll={false}>
      <View style={styles.segment}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setTab('open')}
          style={[styles.segBtn, tab === 'open' && styles.segActive]}
        >
          <Text style={[styles.segText, tab === 'open' && styles.segTextActive]}>{t('conflicts.open', 'Open')}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setTab('resolved')}
          style={[styles.segBtn, tab === 'resolved' && styles.segActive]}
        >
          <Text style={[styles.segText, tab === 'resolved' && styles.segTextActive]}>
            {t('conflicts.resolved', 'Resolved')}
          </Text>
        </Pressable>
      </View>

      <FlatList
        data={conflicts}
        keyExtractor={(c) => c.id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {tab === 'open'
              ? t('conflicts.empty', 'No conflicts. All counters agree.')
              : t('conflicts.emptyResolved', 'No resolved conflicts yet.')}
          </Text>
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  segment: {
    flexDirection: 'row',
    margin: spacing.lg,
    marginBottom: spacing.sm,
    padding: 4,
    backgroundColor: colors.border,
    borderRadius: radius,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius - 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segActive: {
    backgroundColor: colors.card,
  },
  segText: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.muted,
  },
  segTextActive: {
    color: colors.text,
  },
  listContent: {
    padding: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  card: {
    minHeight: minTouch,
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  pressed: {
    opacity: 0.8,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitle: {
    flex: 1,
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeOpen: {
    backgroundColor: '#FEF3C7',
  },
  badgeResolved: {
    backgroundColor: '#DCFCE7',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  desc: {
    fontSize: fontSize.sm,
    color: colors.text,
  },
  meta: {
    fontSize: 12,
    color: colors.muted,
  },
  empty: {
    padding: spacing.xl,
    textAlign: 'center',
    fontSize: fontSize.md,
    color: colors.muted,
  },
});
