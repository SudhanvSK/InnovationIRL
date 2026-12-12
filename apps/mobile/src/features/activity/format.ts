// Formatting helpers for the Activity (audit) screen and detail modal (task D8).
import { formatPaise, type AuditCategory, type AuditItem } from '@khata/core';
import type { MaterialCommunityIcons } from '@expo/vector-icons';
import { t } from '@/i18n';

export type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

export const CATEGORY_ICONS: Record<AuditCategory, IconName> = {
  sale: 'cart',
  payment: 'cash',
  adjustment: 'scale-balance',
  stock: 'package-variant',
  customer: 'account',
  product: 'tag',
  conflict: 'alert',
  sync: 'sync',
  security: 'lock',
  settings: 'cog',
  system: 'information',
};

export function formatAuditValue(key: string, value: unknown): string {
  if (value === null || value === undefined) return '-';
  if (key.endsWith('Paise') && typeof value === 'number') return formatPaise(value);
  if (key.endsWith('Milli') && typeof value === 'number') return String(value / 1000);
  if (typeof value === 'boolean') return value ? t('common.yes', 'Yes') : t('common.no', 'No');
  if (typeof value === 'object') {
    const raw = JSON.stringify(value);
    return raw.length > 200 ? raw.slice(0, 200) : raw;
  }
  return String(value);
}

export function formatOrigin(
  item: Pick<AuditItem, 'origin' | 'deviceName'>,
  translate: typeof t,
): string {
  if (item.origin === 'local') return translate('activity.originThisPhone', 'This phone');
  if (item.origin === 'remote') {
    return translate('activity.originRemote', 'Synced from {device}', { device: item.deviceName });
  }
  return translate('activity.originSystem', 'System');
}
