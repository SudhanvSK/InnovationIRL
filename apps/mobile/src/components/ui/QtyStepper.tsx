import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { formatQty, type Unit } from '@khata/core';
import { useT } from '@/i18n';
import { colors, fontSize, radius, spacing } from '@/theme';
import { Button } from './Button';
import { QtyInput } from './QtyInput';

export type QtyStepperProps = {
  qtyMilli: number;
  unit: Unit;
  onChange: (q: number) => void;
  minMilli?: number;
};

const STEP_MILLI = 1000;

export function QtyStepper({ qtyMilli, unit, onChange, minMilli = STEP_MILLI }: QtyStepperProps) {
  const t = useT();
  const [modalOpen, setModalOpen] = useState(false);
  const [draftQty, setDraftQty] = useState<number | null>(qtyMilli);
  const minusDisabled = qtyMilli <= minMilli;

  const openModal = () => {
    setDraftQty(qtyMilli);
    setModalOpen(true);
  };

  const applyDraft = () => {
    if (draftQty !== null && draftQty >= minMilli) {
      onChange(draftQty);
      setModalOpen(false);
    }
  };

  const modalError =
    draftQty !== null && draftQty < minMilli
      ? t('ui.qtyTooSmall', 'Minimum is {min}', { min: formatQty(minMilli, unit) })
      : null;

  return (
    <>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('ui.decreaseQty', 'Decrease quantity')}
          accessibilityState={{ disabled: minusDisabled }}
          disabled={minusDisabled}
          hitSlop={6}
          onPress={() => onChange(Math.max(minMilli, qtyMilli - STEP_MILLI))}
          style={({ pressed }) => [
            styles.stepBtn,
            minusDisabled && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <MaterialCommunityIcons name="minus" size={22} color={colors.text} accessibilityLabel={t('ui.decreaseQty', 'Decrease quantity')} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('ui.editQty', 'Edit quantity {qty}', { qty: formatQty(qtyMilli, unit) })}
          hitSlop={6}
          onPress={openModal}
          style={({ pressed }) => [styles.valueBtn, pressed && styles.pressed]}
        >
          <Text style={styles.valueText}>{formatQty(qtyMilli, unit)}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('ui.increaseQty', 'Increase quantity')}
          hitSlop={6}
          onPress={() => onChange(qtyMilli + STEP_MILLI)}
          style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
        >
          <MaterialCommunityIcons name="plus" size={22} color={colors.primary} accessibilityLabel={t('ui.increaseQty', 'Increase quantity')} />
        </Pressable>
      </View>

      <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.dialog}>
            <QtyInput
              label={t('ui.quantity', 'Quantity')}
              qtyMilli={draftQty}
              unit={unit}
              onChangeQty={setDraftQty}
              error={modalError}
            />
            <View style={styles.actions}>
              <View style={styles.actionBtn}>
                <Button label={t('common.cancel', 'Cancel')} variant="secondary" onPress={() => setModalOpen(false)} />
              </View>
              <View style={styles.actionBtn}>
                <Button
                  label={t('common.save', 'Save')}
                  disabled={draftQty === null || draftQty < minMilli}
                  onPress={applyDraft}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  stepBtn: {
    minWidth: 44,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  valueBtn: {
    minWidth: 68,
    minHeight: 48,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valueText: { fontSize: fontSize.md, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.7 },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(17, 24, 39, 0.5)',
  },
  dialog: {
    backgroundColor: colors.card,
    borderRadius: radius,
    padding: spacing.lg,
    gap: spacing.md,
  },
  actions: { flexDirection: 'row', gap: spacing.md },
  actionBtn: { flex: 1 },
});
