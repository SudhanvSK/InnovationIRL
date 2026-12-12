// GOLDEN: every screen starts with <Screen title="...">. Safe area, header with back button, optional right action.
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, fontSize, minTouch, spacing } from '@/theme';

export type ScreenProps = {
  title: string;
  children: ReactNode;
  /** Show a back arrow (default true; tab screens pass false). */
  back?: boolean;
  right?: ReactNode;
  /** Wrap children in a ScrollView (default true). Pass false for FlatList screens. */
  scroll?: boolean;
  footer?: ReactNode;
};

export function Screen({ title, children, back = true, right, scroll = true, footer }: ScreenProps) {
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        {back && router.canGoBack() ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} hitSlop={12} style={styles.back}>
            <MaterialCommunityIcons name="arrow-left" size={26} color={colors.text} />
          </Pressable>
        ) : null}
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={styles.fill}>{children}</View>
      )}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { minHeight: minTouch, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.card },
  back: { minWidth: 40, minHeight: 40, justifyContent: 'center' },
  title: { flex: 1, fontSize: fontSize.xl, fontWeight: '700', color: colors.text },
  right: { marginLeft: spacing.sm },
  content: { padding: spacing.lg, gap: spacing.md },
  fill: { flex: 1 },
  footer: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card },
});
