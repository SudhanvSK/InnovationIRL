import { Modal, StyleSheet, Text, View } from 'react-native';
import { useT } from '@/i18n';
import { colors, fontSize, radius, spacing } from '@/theme';
import { Button } from './Button';

export type ConfirmDialogProps = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'primary',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const t = useT();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.actions}>
            <View style={styles.btn}>
              <Button label={cancelLabel ?? t('common.cancel', 'Cancel')} variant="secondary" onPress={onCancel} />
            </View>
            <View style={styles.btn}>
              <Button label={confirmLabel} variant={tone === 'danger' ? 'danger' : 'primary'} onPress={onConfirm} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(17, 24, 39, 0.5)',
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    padding: spacing.xl,
    gap: spacing.md,
  },
  title: { fontSize: fontSize.xl, fontWeight: '700', color: colors.text },
  message: { fontSize: fontSize.md, color: colors.text },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs },
  btn: { flex: 1 },
});
