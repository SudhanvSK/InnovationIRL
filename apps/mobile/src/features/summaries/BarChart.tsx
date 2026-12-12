// Monthly daily-bar chart built strictly from React Native Views (task D7).
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatPaise } from '@khata/core';
import { dayLabel, type MonthlySummary } from '@khata/reports';
import { Card, Segmented, type SegmentedOption } from '@/components/ui';
import { useLanguage, useT } from '@/i18n';
import { colors, fontSize, radius, spacing } from '@/theme';

type MetricKey = 'creditSalesPaise' | 'collectedPaise' | 'cashSalesPaise';

export type BarChartProps = {
  days: MonthlySummary['days'];
  onViewDay: (dayKey: string) => void;
};

const BAR_CONTAINER_HEIGHT = 120;

export function BarChart({ days, onViewDay }: BarChartProps) {
  const t = useT();
  const lang = useLanguage();
  const [metric, setMetric] = useState<MetricKey>('creditSalesPaise');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const metricOptions: SegmentedOption<MetricKey>[] = [
    { value: 'creditSalesPaise', label: t('summaries.creditGiven', 'Credit given') },
    { value: 'collectedPaise', label: t('summaries.collected', 'Collected') },
    { value: 'cashSalesPaise', label: t('summaries.cashSales', 'Cash sales') },
  ];

  let maxVal = 0;
  let highestDay: MonthlySummary['days'][number] | null = null;
  for (const day of days) {
    const val = day[metric];
    if (val > maxVal) {
      maxVal = val;
      highestDay = day;
    }
  }

  const selectedDay = selectedKey ? days.find((d) => d.dayKey === selectedKey) ?? null : null;
  const chartA11y = t('summaries.highestDayA11y', 'Highest day {date}: {amount}', {
    date: highestDay ? dayLabel(highestDay.dayKey, lang) : '-',
    amount: formatPaise(maxVal),
  });

  return (
    <Card style={styles.card}>
      <Segmented options={metricOptions} value={metric} onChange={setMetric} />

      {selectedDay ? (
        <View style={styles.selectedRow}>
          <Text style={styles.selectedText}>
            {t('summaries.barSelected', '{date}: {amount}', {
              date: dayLabel(selectedDay.dayKey, lang),
              amount: formatPaise(selectedDay[metric]),
            })}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => onViewDay(selectedDay.dayKey)}
            hitSlop={8}
          >
            <Text style={styles.viewDay}>{t('summaries.viewDay', 'View day')}</Text>
          </Pressable>
        </View>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessible
        accessibilityLabel={chartA11y}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.barsRow}>
          {days.map((day, index) => {
            const val = day[metric];
            const barHeight = maxVal > 0 ? (val / maxVal) * BAR_CONTAINER_HEIGHT : 0;
            const dayNum = Number(day.dayKey.slice(-2));
            const showLabel = (index + 1) % 5 === 0 || dayNum === 1;
            const isSelected = selectedKey === day.dayKey;

            return (
              <Pressable
                key={day.dayKey}
                accessibilityRole="button"
                accessibilityLabel={t('summaries.barSelected', '{date}: {amount}', {
                  date: dayLabel(day.dayKey, lang),
                  amount: formatPaise(val),
                })}
                onPress={() => setSelectedKey(day.dayKey)}
                style={styles.barCol}
              >
                <View style={styles.barSlot}>
                  <View
                    style={[
                      styles.bar,
                      { height: barHeight },
                      isSelected && styles.barSelected,
                    ]}
                  />
                </View>
                <Text style={styles.dayLabel}>{showLabel ? String(dayNum) : ' '}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  selectedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  selectedText: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  viewDay: { fontSize: fontSize.md, fontWeight: '700', color: colors.primary },
  scrollContent: { paddingTop: spacing.xs, paddingBottom: spacing.xs },
  barsRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  barCol: { alignItems: 'center', width: 12 },
  barSlot: {
    height: BAR_CONTAINER_HEIGHT,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  bar: {
    width: 8,
    backgroundColor: colors.primary,
    borderTopLeftRadius: radius / 4,
    borderTopRightRadius: radius / 4,
  },
  barSelected: {
    backgroundColor: colors.info,
  },
  dayLabel: {
    marginTop: 4,
    fontSize: 10,
    color: colors.muted,
  },
});
