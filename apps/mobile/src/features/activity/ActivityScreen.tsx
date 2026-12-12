// Activity (audit) tab screen (task D8). Category chips, paged audit list, detail modal.
import { useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatDateTime, type AuditCategory, type AuditItem } from '@khata/core';
import { Button, ListRow, Screen } from '@/components/ui';
import { useAudit } from '@/data';
import { Chip } from '@/features/common/Chip';
import { useT } from '@/i18n';
import { colors, fontSize, spacing } from '@/theme';
import { AuditDetailModal } from './AuditDetailModal';
import { CATEGORY_ICONS, formatOrigin } from './format';

const PAGE_SIZE = 100;

type CategoryOption = {
  value: AuditCategory | undefined;
  key: string;
  fallback: string;
};

const CATEGORIES: readonly CategoryOption[] = [
  { value: undefined, key: 'activity.catAll', fallback: 'All' },
  { value: 'sale', key: 'activity.catSales', fallback: 'Sales' },
  { value: 'payment', key: 'activity.catPayments', fallback: 'Payments' },
  { value: 'adjustment', key: 'activity.catAdjustments', fallback: 'Adjustments' },
  { value: 'stock', key: 'activity.catStock', fallback: 'Stock' },
  { value: 'customer', key: 'activity.catCustomers', fallback: 'Customers' },
  { value: 'product', key: 'activity.catProducts', fallback: 'Products' },
  { value: 'conflict', key: 'activity.catConflicts', fallback: 'Conflicts' },
  { value: 'sync', key: 'activity.catSync', fallback: 'Sync' },
  { value: 'security', key: 'activity.catSecurity', fallback: 'Security' },
  { value: 'settings', key: 'activity.catSettings', fallback: 'Settings' },
];

export default function ActivityScreen() {
  const t = useT();
  const [category, setCategory] = useState<AuditCategory | undefined>(undefined);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<AuditItem | null>(null);

  const items = useAudit({ category, limit });

  const selectCategory = (next: AuditCategory | undefined) => {
    setCategory(next);
    setLimit(PAGE_SIZE);
  };

  const renderItem = ({ item }: { item: AuditItem }) => {
    const origin = formatOrigin(item, t);
    const subtitle = `${formatDateTime(item.at)} | ${item.deviceName} | ${origin}`;
    return (
      <ListRow
        icon={CATEGORY_ICONS[item.category]}
        title={item.summary}
        subtitle={subtitle}
        onPress={() => setSelected(item)}
      />
    );
  };

  return (
    <Screen title={t('activity.title', 'Activity')} back={false} scroll={false}>
      <View style={styles.chipBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {CATEGORIES.map((c) => (
            <Chip
              key={c.key}
              label={t(c.key, c.fallback)}
              selected={category === c.value}
              onPress={() => selectCategory(c.value)}
            />
          ))}
        </ScrollView>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <Text style={styles.empty}>{t('activity.empty', 'No activity yet.')}</Text>
        }
        ListFooterComponent={
          items.length >= limit ? (
            <View style={styles.footer}>
              <Button
                label={t('activity.loadMore', 'Load more')}
                variant="secondary"
                onPress={() => setLimit((prev) => prev + PAGE_SIZE)}
              />
            </View>
          ) : undefined
        }
      />

      <AuditDetailModal item={selected} onClose={() => setSelected(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chipBar: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.card,
  },
  chips: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  empty: {
    padding: spacing.xl,
    textAlign: 'center',
    fontSize: fontSize.md,
    color: colors.muted,
  },
  footer: {
    padding: spacing.lg,
  },
});
