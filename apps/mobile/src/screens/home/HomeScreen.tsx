import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  Avatar,
  Card,
  EmptyState,
  ErrorBanner,
  KeyValueRow,
  MoneyText,
  Screen,
  SectionHeader,
  SyncChip,
} from '@/components/ui';
import { useDashboard, useRecentCustomers, useSettings, useSyncInfo } from '@/data';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, radius, spacing } from '@/theme';

function firstWord(name: string): string {
  const part = name.trim().split(/\s+/)[0];
  return part && part.length > 0 ? part : name;
}

export default function HomeScreen() {
  const t = useT();
  const settings = useSettings();
  const syncInfo = useSyncInfo();
  const dashboard = useDashboard();
  const recentCustomers = useRecentCustomers(6);

  const shopTitle = settings.shopName || t('home.title', 'Home');
  const pendingChanges = Math.max(dashboard.pendingOpCount, syncInfo.pendingCount);

  return (
    <Screen
      title={shopTitle}
      back={false}
      right={
        <SyncChip
          status={syncInfo.status}
          pendingCount={syncInfo.pendingCount}
          onPress={() => router.push(routes.sync())}
        />
      }
    >
      <View style={styles.actionsRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('home.newSale', 'New sale')}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.push(routes.newSale());
          }}
          style={({ pressed }) => [styles.actionBtn, styles.primaryBtn, pressed && styles.pressed]}
        >
          <MaterialCommunityIcons
            name="cart-plus"
            size={26}
            color={colors.primaryText}
            accessibilityLabel={t('home.newSale', 'New sale')}
          />
          <Text style={styles.primaryLabel} numberOfLines={2}>
            {t('home.newSale', 'New sale')}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('home.receivePayment', 'Receive payment')}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.push(routes.newPayment());
          }}
          style={({ pressed }) => [styles.actionBtn, styles.secondaryBtn, pressed && styles.pressed]}
        >
          <MaterialCommunityIcons
            name="cash-plus"
            size={26}
            color={colors.primary}
            accessibilityLabel={t('home.receivePayment', 'Receive payment')}
          />
          <Text style={styles.secondaryLabel} numberOfLines={2}>
            {t('home.receivePayment', 'Receive payment')}
          </Text>
        </Pressable>
      </View>

      {dashboard.openConflictCount > 0 ? (
        <ErrorBanner
          tone="danger"
          message={t('home.conflictsBanner', '{count} conflicts need review', {
            count: dashboard.openConflictCount,
          })}
          onPress={() => router.push(routes.conflicts())}
        />
      ) : null}

      {dashboard.lowStockCount > 0 ? (
        <ErrorBanner
          tone="warning"
          message={t('home.lowStockBanner', '{count} items low on stock', {
            count: dashboard.lowStockCount,
          })}
          onPress={() => router.push('/products')}
        />
      ) : null}

      {pendingChanges > 0 ? (
        <ErrorBanner
          tone="info"
          message={t('home.pendingSyncBanner', '{count} changes waiting to sync', {
            count: pendingChanges,
          })}
          onPress={() => router.push(routes.sync())}
        />
      ) : null}

      <Card style={styles.todayCard}>
        <SectionHeader title={t('home.today', 'Today')} />
        <View style={styles.rows}>
          <KeyValueRow
            label={t('home.creditGiven', 'Credit given')}
            value={<MoneyText paise={dashboard.creditSalesPaise} />}
          />
          <KeyValueRow
            label={t('home.cashSales', 'Cash sales')}
            value={<MoneyText paise={dashboard.cashSalesPaise} />}
          />
          <KeyValueRow
            label={t('home.collected', 'Collected')}
            value={<MoneyText paise={dashboard.collectedPaise} />}
          />
          <KeyValueRow
            label={t('home.salesCountLabel', 'Sales')}
            value={String(dashboard.salesCount)}
          />
        </View>
        <View style={styles.divider} />
        <View style={styles.totalBlock}>
          <Text style={styles.totalLabel}>
            {t('home.totalDue', 'Total due from customers')}
          </Text>
          <MoneyText paise={dashboard.receivablePaise} kind="balance" size="xxl" />
        </View>
      </Card>

      <SectionHeader
        title={t('home.quickSale', 'Quick sale')}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('home.allCustomers', 'All customers')}
            hitSlop={10}
            onPress={() => router.push('/customers')}
          >
            <Text style={styles.linkText}>{t('home.allCustomers', 'All customers')}</Text>
          </Pressable>
        }
      />

      {recentCustomers.length === 0 ? (
        <Card>
          <EmptyState
            icon="account-group"
            title={t('home.noRecentTitle', 'No recent customers yet')}
            message={t(
              'home.noRecentMsg',
              'Customers you bill will appear here for fast repeat sales.',
            )}
            actionLabel={t('home.viewCustomers', 'Open customers')}
            onAction={() => router.push('/customers')}
          />
        </Card>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickRow}
        >
          {recentCustomers.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityLabel={t('home.quickSaleCustomer', 'New sale for {name}', {
                name: c.name,
              })}
              accessibilityHint={t(
                'home.quickSaleHint',
                'Tap for new sale, hold to view customer details',
              )}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push(routes.newSale(c.id));
              }}
              onLongPress={() => router.push(routes.customer(c.id))}
              style={({ pressed }) => [styles.quickChip, pressed && styles.pressed]}
            >
              <Avatar name={c.name} size={44} />
              <Text style={styles.quickName} numberOfLines={1}>
                {firstWord(c.name)}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  actionsRow: { flexDirection: 'row', gap: spacing.md },
  actionBtn: {
    flex: 1,
    minHeight: 72,
    borderRadius: radius,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  primaryBtn: { backgroundColor: colors.primary },
  secondaryBtn: {
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  pressed: { opacity: 0.82 },
  primaryLabel: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.primaryText,
    textAlign: 'center',
  },
  secondaryLabel: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.primary,
    textAlign: 'center',
  },
  todayCard: { gap: spacing.md },
  rows: { gap: spacing.xs },
  divider: { height: 1, backgroundColor: colors.border },
  totalBlock: { gap: spacing.xs },
  totalLabel: { fontSize: fontSize.md, fontWeight: '600', color: colors.muted },
  linkText: { fontSize: fontSize.md, fontWeight: '700', color: colors.primary },
  quickRow: { gap: spacing.sm, paddingVertical: spacing.xs },
  quickChip: {
    minWidth: 80,
    maxWidth: 108,
    minHeight: 84,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  quickName: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, textAlign: 'center' },
});
