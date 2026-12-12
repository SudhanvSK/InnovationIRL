import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { LIMITS, normalizePhone, type CustomerInput } from '@khata/core';
import { AmountInput, Button, EmptyState, Screen, TextField, showToast } from '@/components/ui';
import { useCustomer } from '@/data';
import { createCustomer, updateCustomer } from '@/domain';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { spacing } from '@/theme';

export default function CustomerFormScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEdit = typeof id === 'string' && id.length > 0;
  const existing = useCustomer(id ?? '');

  const [name, setName] = useState(existing?.name ?? '');
  const [phone, setPhone] = useState(existing?.phone ?? '');
  const [creditLimitPaise, setCreditLimitPaise] = useState<number | null>(
    existing?.creditLimitPaise ?? null,
  );
  const [note, setNote] = useState(existing?.note ?? '');

  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [creditLimitError, setCreditLimitError] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const syncedIdRef = useRef<string | null>(existing?.id ?? null);
  useEffect(() => {
    if (existing && syncedIdRef.current !== existing.id) {
      syncedIdRef.current = existing.id;
      setName(existing.name);
      setPhone(existing.phone ?? '');
      setCreditLimitPaise(existing.creditLimitPaise);
      setNote(existing.note ?? '');
    }
  }, [existing]);

  if (isEdit && !existing) {
    return (
      <Screen title={t('customers.editCustomer', 'Edit customer')}>
        <EmptyState
          icon="account-group"
          title={t('customers.notFound', 'Customer not found')}
          actionLabel={t('common.back', 'Back')}
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  const handleSave = () => {
    setNameError(null);
    setPhoneError(null);
    setCreditLimitError(null);
    setNoteError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError(t('customers.nameRequired', 'Enter a customer name'));
      return;
    }

    const rawPhone = phone.trim();
    const normalizedPhone = rawPhone.length > 0 ? normalizePhone(rawPhone) : null;
    if (rawPhone.length > 0 && normalizedPhone === null) {
      setPhoneError(t('customers.invalidPhone', 'Enter a 10-digit mobile number'));
      return;
    }

    if (creditLimitPaise !== null && (creditLimitPaise <= 0 || creditLimitPaise > LIMITS.maxAmountPaise)) {
      setCreditLimitError(t('common.invalidAmount', 'Enter a valid amount'));
      return;
    }

    const trimmedNote = note.trim() || null;

    setSaving(true);
    try {
      if (isEdit && existing) {
        const patch: Partial<CustomerInput> = {};
        if (trimmedName !== existing.name) patch.name = trimmedName;
        if (normalizedPhone !== existing.phone) patch.phone = normalizedPhone;
        if (creditLimitPaise !== existing.creditLimitPaise) patch.creditLimitPaise = creditLimitPaise;
        if (trimmedNote !== existing.note) patch.note = trimmedNote;

        if (Object.keys(patch).length === 0) {
          router.back();
          return;
        }
        const res = updateCustomer(existing.id, patch);
        if (res.ok) {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          showToast(t('customers.updatedToast', 'Customer updated'), 'success');
          router.back();
          return;
        }
        applyDomainError(res.error.field, res.error.message);
        return;
      }

      const res = createCustomer({
        name: trimmedName,
        phone: normalizedPhone,
        creditLimitPaise,
        note: trimmedNote,
      });
      if (res.ok) {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        showToast(t('customers.createdToast', 'Customer added'), 'success');
        router.replace(routes.customer(res.value.customerId));
        return;
      }
      applyDomainError(res.error.field, res.error.message);
    } finally {
      setSaving(false);
    }
  };

  const applyDomainError = (field: string | undefined, message: string) => {
    switch (field) {
      case 'name':
        setNameError(message);
        break;
      case 'phone':
        setPhoneError(message);
        break;
      case 'creditLimitPaise':
        setCreditLimitError(message);
        break;
      case 'note':
        setNoteError(message);
        break;
      default:
        showToast(message, 'error');
        break;
    }
  };

  const title = isEdit
    ? t('customers.editCustomer', 'Edit customer')
    : t('customers.newCustomer', 'New customer');

  return (
    <Screen
      title={title}
      scroll={false}
      footer={
        <Button
          label={t('customers.save', 'Save customer')}
          icon="check"
          loading={saving}
          onPress={handleSave}
        />
      }
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <TextField
            label={t('customers.name', 'Customer name')}
            value={name}
            onChangeText={(s) => {
              setName(s);
              if (nameError) setNameError(null);
            }}
            placeholder={t('customers.namePlaceholder', 'Ramesh Kirana')}
            maxLength={LIMITS.nameMax}
            autoFocus={!isEdit}
            error={nameError}
          />
          <TextField
            label={t('customers.phone', 'Phone number')}
            value={phone}
            onChangeText={(s) => {
              setPhone(s);
              if (phoneError) setPhoneError(null);
            }}
            placeholder="9876543210"
            keyboardType="phone-pad"
            maxLength={14}
            error={phoneError}
          />
          <AmountInput
            label={t('customers.creditLimit', 'Credit limit')}
            valuePaise={creditLimitPaise}
            onChangePaise={(p) => {
              setCreditLimitPaise(p);
              if (creditLimitError) setCreditLimitError(null);
            }}
            error={creditLimitError}
          />
          <TextField
            label={t('common.note', 'Note')}
            value={note}
            onChangeText={(s) => {
              setNote(s);
              if (noteError) setNoteError(null);
            }}
            placeholder={t('customers.notePlaceholder', 'Optional note')}
            maxLength={LIMITS.noteMax}
            multiline
            error={noteError}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.md },
});
