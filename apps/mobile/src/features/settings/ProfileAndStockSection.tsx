// Settings sections 1-3: Shop profile, Language switcher, and Stock alert threshold (task D9).
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ShopSettings } from '@khata/core';
import { Button, Card, Chip, SectionHeader, TextField, showToast } from '@/components/ui';
import { updateSettings } from '@/domain';
import { setLanguage, useLanguage, useT, type Language } from '@/i18n';
import { spacing } from '@/theme';

const LANG_OPTIONS: readonly { value: Language; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'kn', label: 'ಕನ್ನಡ' },
  { value: 'hi', label: 'हिन्दी' },
];

export type ProfileAndStockSectionProps = {
  settings: ShopSettings;
};

export function ProfileAndStockSection({ settings }: ProfileAndStockSectionProps) {
  const t = useT();
  const lang = useLanguage();

  const [shopName, setShopName] = useState(settings.shopName);
  const [ownerPhone, setOwnerPhone] = useState(settings.ownerPhone ?? '');
  const [upiId, setUpiId] = useState(settings.upiId ?? '');
  const [reminderFooter, setReminderFooter] = useState(settings.reminderFooter ?? '');
  const [lowStockUnits, setLowStockUnits] = useState(String(settings.lowStockDefaultMilli / 1000));
  const [errors, setErrors] = useState<Record<string, string>>({});

  const onSaveProfile = () => {
    const patch: Partial<ShopSettings> = {};
    if (shopName.trim() !== settings.shopName) patch.shopName = shopName.trim();
    const normPhone = ownerPhone.trim() === '' ? null : ownerPhone.trim();
    if (normPhone !== settings.ownerPhone) patch.ownerPhone = normPhone;
    const normUpi = upiId.trim() === '' ? null : upiId.trim();
    if (normUpi !== settings.upiId) patch.upiId = normUpi;
    const normFooter = reminderFooter.trim() === '' ? null : reminderFooter.trim();
    if (normFooter !== settings.reminderFooter) patch.reminderFooter = normFooter;

    if (Object.keys(patch).length === 0) {
      setErrors({});
      showToast(t('settings.savedToast', 'Settings saved'), 'success');
      return;
    }

    const r = updateSettings(patch);
    if (!r.ok) {
      if (r.error.field) {
        setErrors({ [r.error.field]: r.error.message });
      } else {
        showToast(r.error.message, 'error');
      }
      return;
    }
    setErrors({});
    showToast(t('settings.savedToast', 'Settings saved'), 'success');
  };

  const onSaveStockAlert = () => {
    const parsed = Number(lowStockUnits.trim());
    if (!Number.isFinite(parsed) || parsed < 0) {
      setErrors({ lowStockDefaultMilli: t('common.invalidQty', 'Enter a valid quantity') });
      return;
    }
    const milli = Math.round(parsed * 1000);
    if (milli === settings.lowStockDefaultMilli) {
      setErrors({});
      showToast(t('settings.savedToast', 'Settings saved'), 'success');
      return;
    }
    const r = updateSettings({ lowStockDefaultMilli: milli });
    if (!r.ok) {
      if (r.error.field) {
        setErrors({ [r.error.field]: r.error.message });
      } else {
        showToast(r.error.message, 'error');
      }
      return;
    }
    setErrors({});
    showToast(t('settings.savedToast', 'Settings saved'), 'success');
  };

  return (
    <>
      <SectionHeader title={t('settings.profileSection', 'Shop profile')} />
      <Card style={styles.card}>
        <TextField
          label={t('settings.shopName', 'Shop name')}
          value={shopName}
          onChangeText={setShopName}
          error={errors.shopName}
        />
        <TextField
          label={t('settings.ownerPhone', 'Owner phone')}
          value={ownerPhone}
          onChangeText={setOwnerPhone}
          keyboardType="phone-pad"
          maxLength={10}
          error={errors.ownerPhone}
        />
        <TextField
          label={t('settings.upiId', 'UPI ID')}
          value={upiId}
          onChangeText={setUpiId}
          placeholder="shop@upi"
          error={errors.upiId}
        />
        <TextField
          label={t('settings.reminderFooter', 'Reminder footer')}
          value={reminderFooter}
          onChangeText={setReminderFooter}
          multiline
          error={errors.reminderFooter}
        />
        <Button label={t('settings.saveProfile', 'Save profile')} onPress={onSaveProfile} />
      </Card>

      <SectionHeader title={t('settings.language', 'Language')} />
      <Card style={styles.card}>
        <View style={styles.chipRow}>
          {LANG_OPTIONS.map((opt) => (
            <Chip
              key={opt.value}
              label={opt.label}
              selected={lang === opt.value}
              onPress={() => setLanguage(opt.value)}
            />
          ))}
        </View>
      </Card>

      <SectionHeader title={t('settings.stockAlertsSection', 'Stock alerts')} />
      <Card style={styles.card}>
        <TextField
          label={t('settings.lowStockDefault', 'Default low-stock level')}
          value={lowStockUnits}
          onChangeText={setLowStockUnits}
          keyboardType="decimal-pad"
          error={errors.lowStockDefaultMilli}
        />
        <Button label={t('settings.saveStockAlert', 'Save stock alert')} onPress={onSaveStockAlert} />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
