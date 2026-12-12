// Reminder composer screen (task D6). Generates localized reminder + demo UPI link, allows edits, share/copy.
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Share, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { buildReminder, type ReminderLang } from '@khata/reports';
import { Button, Card, Chip, EmptyState, Screen, showToast } from '@/components/ui';
import { useCustomerStatement, useSettings } from '@/data';
import { useLanguage, useT } from '@/i18n';
import { colors, fontSize, radius, spacing } from '@/theme';

const LANG_OPTIONS: readonly { value: ReminderLang; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'kn', label: 'ಕನ್ನಡ' },
  { value: 'hi', label: 'हिन्दी' },
];

const COUNT_OPTIONS = [3, 5, 10] as const;

export default function ReminderComposerScreen() {
  const t = useT();
  const appLang = useLanguage();
  const { customerId } = useLocalSearchParams<{ customerId: string }>();
  const statement = useCustomerStatement(customerId ?? '');
  const settings = useSettings();

  const hasUpi = Boolean(settings.upiId && settings.upiId.trim().length > 0);
  const [lang, setLang] = useState<ReminderLang>(appLang);
  const [includeUpi, setIncludeUpi] = useState<boolean>(hasUpi);
  const [maxItems, setMaxItems] = useState<number>(5);
  const [draftText, setDraftText] = useState<string | null>(null);

  if (!statement) {
    return (
      <Screen title={t('reminders.composerTitle', 'Payment reminder')}>
        <EmptyState
          icon="account-group"
          title={t('reminders.customerNotFound', 'Customer not found')}
        />
      </Screen>
    );
  }

  const generated = buildReminder(statement, {
    lang,
    includeUpi: hasUpi && includeUpi,
    maxItems,
  });
  const footer = settings.reminderFooter?.trim();
  const generatedText = footer ? `${generated.text}\n${footer}` : generated.text;
  const text = draftText ?? generatedText;

  const onShare = async () => {
    try {
      await Share.share({ message: text });
    } catch {
      showToast(t('common.error', 'Something went wrong'), 'error');
    }
  };

  const onCopy = async () => {
    await Clipboard.setStringAsync(text);
    showToast(t('reminders.copiedToast', 'Copied'), 'success');
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.flex}
    >
      <Screen
        title={t('reminders.composerTitle', 'Payment reminder')}
        footer={
          <View style={styles.footerBtns}>
            <Button
              label={t('reminders.share', 'Share')}
              icon="share-variant"
              onPress={() => void onShare()}
            />
            <Button
              label={t('reminders.copy', 'Copy')}
              icon="content-copy"
              variant="secondary"
              onPress={() => void onCopy()}
            />
          </View>
        }
      >
        <Card style={styles.controlsCard}>
          <Text style={styles.sectionLabel}>{t('reminders.language', 'Language')}</Text>
          <View style={styles.chipRow}>
            {LANG_OPTIONS.map((opt) => (
              <Chip
                key={opt.value}
                label={opt.label}
                selected={lang === opt.value}
                onPress={() => setLang(opt.value)}
              />
            ))}
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.switchLabel}>{t('reminders.includeUpi', 'Include UPI link (demo)')}</Text>
              {!hasUpi ? (
                <Text style={styles.hint}>{t('reminders.addUpiHint', 'Add your UPI ID in Settings')}</Text>
              ) : null}
            </View>
            <Switch
              value={hasUpi && includeUpi}
              disabled={!hasUpi}
              onValueChange={setIncludeUpi}
              accessibilityLabel={t('reminders.includeUpi', 'Include UPI link (demo)')}
            />
          </View>

          <Text style={styles.sectionLabel}>{t('reminders.lastEntries', 'Entries to include')}</Text>
          <View style={styles.chipRow}>
            {COUNT_OPTIONS.map((n) => (
              <Chip
                key={n}
                label={t('reminders.lastN', 'Last {n}', { n })}
                selected={maxItems === n}
                onPress={() => setMaxItems(n)}
              />
            ))}
          </View>
        </Card>

        <View style={styles.editorWrap}>
          <TextInput
            style={styles.editor}
            multiline
            value={text}
            onChangeText={setDraftText}
            textAlignVertical="top"
            accessibilityLabel={t('reminders.composerTitle', 'Payment reminder')}
          />
          {draftText !== null ? (
            <Button
              label={t('reminders.resetText', 'Reset text')}
              variant="secondary"
              onPress={() => setDraftText(null)}
            />
          ) : null}
        </View>

        {generated.upiLink ? (
          <Card style={styles.upiBox}>
            <Text style={styles.upiLabel}>{t('reminders.demoUpiLabel', 'Demo UPI link (no real payment)')}</Text>
            <Text style={styles.upiValue} selectable>
              {generated.upiLink}
            </Text>
          </Card>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  controlsCard: { gap: spacing.md },
  sectionLabel: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  switchText: { flex: 1, gap: 2 },
  switchLabel: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  hint: { fontSize: fontSize.sm, color: colors.muted },
  editorWrap: { gap: spacing.sm },
  editor: {
    minHeight: 220,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
    padding: spacing.md,
    fontSize: fontSize.md,
    color: colors.text,
    lineHeight: 22,
  },
  upiBox: { gap: spacing.xs, backgroundColor: colors.bg },
  upiLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.muted },
  upiValue: { fontSize: 12, color: colors.info },
  footerBtns: { gap: spacing.sm },
});
