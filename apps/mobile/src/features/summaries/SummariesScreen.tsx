// Daily and monthly summaries screen (task D7). Uses @khata/reports over readDb via useQuery.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { dayKeyIST, formatPaise, formatQty, monthKeyIST } from '@khata/core';
import { dayLabel, getDailySummary, getMonthlySummary, shiftDay, shiftMonth } from '@khata/reports';
import {
  Card,
  Chip,
  EmptyState,
  KeyValueRow,
  ListRow,
  MoneyText,
  Screen,
  SectionHeader,
  Segmented,
  type SegmentedOption,
} from '@/components/ui';
import { readDb, useQuery } from '@/data';
import { useLanguage, useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, minTouch, spacing } from '@/theme';
import { BarChart } from './BarChart';

type Mode = 'daily' | 'monthly';

function formatMonthLabel(monthKey: string, lang: 'en' | 'kn' | 'hi'): string {
  const label = dayLabel(`${monthKey}-01`, lang);
  const parts = label.split(' ');
  const year = monthKey.slice(0, 4);
  return parts.length >= 2 ? `${parts.slice(1).join(' ')} ${year}` : monthKey;
}

function formatSignedPaise(paise: number): string {
  if (paise > 0) return `+${formatPaise(paise)}`;
  return formatPaise(paise);
}

export default function SummariesScreen() {
  const t = useT();
  const lang = useLanguage();
  const [todayKey] = useState(() => dayKeyIST(Date.now()));
  const [todayMonthKey] = useState(() => monthKeyIST(Date.now()));

  const [mode, setMode] = useState<Mode>('daily');
  const [dayKey, setDayKey] = useState(todayKey);
  const [monthKey, setMonthKey] = useState(todayMonthKey);

  const daily = useQuery(() => getDailySummary(readDb, dayKey), [dayKey]);
  const monthly = useQuery(() => getMonthlySummary(readDb, monthKey), [monthKey]);

  const modeOptions: SegmentedOption<Mode>[] = [
    { value: 'daily', label: t('summaries.daily', 'Daily') },
    { value: 'monthly', label: t('summaries.monthly', 'Monthly') },
  ];

  const isToday = dayKey === todayKey;
  const isCurrentMonth = monthKey >= todayMonthKey;
  const summary = mode === 'daily' ? daily : monthly;

  return (
    <Screen title={t('summaries.title', 'Summaries')}>
      <Segmented options={modeOptions} value={mode} onChange={setMode} />

      <Card style={styles.navCard}>
        <View style={styles.navRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back', 'Back')}
            onPress={() =>
              mode === 'daily' ? setDayKey(shiftDay(dayKey, -1)) : setMonthKey(shiftMonth(monthKey, -1))
            }
            style={styles.arrowBtn}
          >
            <MaterialCommunityIcons name="chevron-left" size={28} color={colors.text} />
          </Pressable>

          <Text style={styles.periodText}>
            {mode === 'daily' ? dayLabel(dayKey, lang) : formatMonthLabel(monthKey, lang)}
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.next', 'Next')}
            disabled={mode === 'daily' ? isToday : isCurrentMonth}
            onPress={() =>
              mode === 'daily' ? setDayKey(shiftDay(dayKey, 1)) : setMonthKey(shiftMonth(monthKey, 1))
            }
            style={[styles.arrowBtn, (mode === 'daily' ? isToday : isCurrentMonth) && styles.disabled]}
          >
            <MaterialCommunityIcons name="chevron-right" size={28} color={colors.text} />
          </Pressable>
        </View>

        {mode === 'daily' && !isToday ? (
          <View style={styles.todayWrap}>
            <Chip label={t('summaries.today', 'Today')} onPress={() => setDayKey(todayKey)} />
          </View>
        ) : null}
      </Card>

      <Card style={styles.totalsCard}>
        <KeyValueRow
          label={`${t('summaries.creditGiven', 'Credit given')} (${summary.creditSalesCount})`}
          value={<MoneyText paise={summary.creditSalesPaise} />}
        />
        <KeyValueRow
          label={`${t('summaries.cashSales', 'Cash sales')} (${summary.cashSalesCount})`}
          value={<MoneyText paise={summary.cashSalesPaise} />}
        />
        <KeyValueRow
          label={`${t('summaries.collected', 'Collected')} (${summary.collectedCount})`}
          value={<MoneyText paise={summary.collectedPaise} />}
        />
        <View style={styles.splitRow}>
          <Text style={styles.splitText}>
            {t('summaries.cash', 'Cash')}: {formatPaise(summary.cashIn.cashPaise)} |{' '}
            {t('summaries.upi', 'UPI')}: {formatPaise(summary.cashIn.upiPaise)} |{' '}
            {t('summaries.other', 'Other')}: {formatPaise(summary.cashIn.otherPaise)}
          </Text>
        </View>
        <KeyValueRow
          label={`${t('summaries.adjustments', 'Adjustments')} (${summary.adjustmentsCount})`}
          value={formatSignedPaise(summary.adjustmentsPaise)}
        />
        <KeyValueRow
          label={t('summaries.netDueChange', 'Change in dues')}
          value={formatSignedPaise(summary.netDueChangePaise)}
        />
        {mode === 'monthly' ? (
          <>
            <KeyValueRow
              label={t('summaries.dueAtStart', 'Due at start')}
              value={<MoneyText paise={monthly.dueAtStartPaise} kind="balance" />}
            />
            <KeyValueRow
              label={t('summaries.dueAtEnd', 'Due at end')}
              value={<MoneyText paise={monthly.dueAtEndPaise} kind="balance" />}
            />
          </>
        ) : (
          <KeyValueRow
            label={t('summaries.totalDueEndOfDay', 'Total due at end of day')}
            value={<MoneyText paise={daily.dueAtEndPaise} kind="balance" />}
          />
        )}
        <KeyValueRow
          label={t('summaries.newCustomers', 'New customers')}
          value={summary.newCustomers}
        />
      </Card>

      {mode === 'monthly' ? (
        <BarChart
          days={monthly.days}
          onViewDay={(pickedDayKey) => {
            setDayKey(pickedDayKey);
            setMode('daily');
          }}
        />
      ) : null}

      <SectionHeader title={t('summaries.topProducts', 'Top products')} />
      {summary.topProducts.length === 0 ? (
        <EmptyState icon="chart-bar" title={t('summaries.noData', 'No entries for this period.')} />
      ) : (
        <Card style={styles.listCard}>
          {summary.topProducts.map((p) => (
            <ListRow
              key={p.productId}
              title={p.name}
              subtitle={formatQty(p.qtyMilli, p.unit)}
              right={<MoneyText paise={p.amountPaise} />}
            />
          ))}
        </Card>
      )}

      {mode === 'monthly' && monthly.topDebtors.length > 0 ? (
        <>
          <SectionHeader title={t('summaries.topDebtors', 'Top debtors')} />
          <Card style={styles.listCard}>
            {monthly.topDebtors.map((c) => (
              <ListRow
                key={c.customerId}
                title={c.name}
                right={<MoneyText paise={c.balancePaise} kind="balance" />}
                onPress={() => router.push(routes.customer(c.customerId))}
              />
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  navCard: { gap: spacing.sm, paddingVertical: spacing.sm },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrowBtn: { minWidth: minTouch, minHeight: minTouch, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.3 },
  periodText: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  todayWrap: { alignItems: 'center' },
  totalsCard: { gap: spacing.xs },
  splitRow: { paddingBottom: spacing.xs },
  splitText: { fontSize: fontSize.sm, color: colors.muted },
  listCard: { padding: 0, overflow: 'hidden' },
});
