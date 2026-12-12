import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Badge, Card, ListRow, Screen } from '@/components/ui';
import { useConflicts } from '@/data';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, spacing } from '@/theme';

export default function MoreScreen() {
  const t = useT();
  const openConflicts = useConflicts('open').length;

  return (
    <Screen title={t('more.title', 'More')} back={false}>
      <Card style={styles.menuCard}>
        <ListRow
          icon="bell-ring"
          title={t('more.reminders', 'Reminders')}
          onPress={() => router.push(routes.reminders())}
        />
        <ListRow
          icon="chart-bar"
          title={t('more.summaries', 'Summaries')}
          onPress={() => router.push(routes.summaries())}
        />
        <ListRow
          icon="alert-circle"
          title={t('more.conflicts', 'Conflicts')}
          right={
            <Badge
              label={String(openConflicts)}
              tone={openConflicts > 0 ? 'danger' : 'neutral'}
            />
          }
          onPress={() => router.push(routes.conflicts())}
        />
        <ListRow
          icon="sync"
          title={t('more.sync', 'Sync status')}
          onPress={() => router.push(routes.sync())}
        />
        <ListRow
          icon="gavel"
          title={t('more.judge', 'Judge panel')}
          onPress={() => router.push(routes.judge())}
        />
        <ListRow
          icon="cog"
          title={t('more.settings', 'Settings')}
          onPress={() => router.push(routes.settings())}
        />
      </Card>

      <View style={styles.bottomWrap}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('more.kit', 'UI kit')}
          hitSlop={12}
          onPress={() => router.push(routes.kit())}
          style={({ pressed }) => [styles.kitLink, pressed && styles.pressed]}
        >
          <MaterialCommunityIcons
            name="palette"
            size={18}
            color={colors.muted}
            accessibilityLabel={t('more.kit', 'UI kit')}
          />
          <Text style={styles.kitText}>{t('more.kit', 'UI kit')}</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  menuCard: { padding: 0, overflow: 'hidden' },
  bottomWrap: { alignItems: 'center', paddingTop: spacing.md },
  kitLink: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  pressed: { opacity: 0.7 },
  kitText: { fontSize: fontSize.sm, color: colors.muted, fontWeight: '600' },
});
