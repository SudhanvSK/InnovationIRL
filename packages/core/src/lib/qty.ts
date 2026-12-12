// Quantities are integer thousandths (qtyMilli): 1 pcs = 1000, 1.5 kg = 1500, 500 g = 500000.
import type { Unit } from '../model/primitives';

/** kg and l allow up to 3 decimals; every other unit is a whole count. */
export function isDecimalUnit(u: Unit): boolean {
  return u === 'kg' || u === 'l';
}

/** 1500 kg -> "1.5 kg", 3000 pcs -> "3 pcs", 500000 g -> "500 g". */
export function formatQty(qtyMilli: number, unit: Unit): string {
  const sign = qtyMilli < 0 ? '-' : '';
  const abs = Math.abs(qtyMilli);
  const whole = Math.floor(abs / 1000);
  const frac = abs % 1000;
  const fracStr = frac === 0 ? '' : `.${String(frac).padStart(3, '0').replace(/0+$/, '')}`;
  return `${sign}${whole}${fracStr} ${unit}`;
}

/**
 * Parse what the user typed in a quantity field. Returns qtyMilli (0 or more) or null.
 * pcs, pack, dozen, g, ml: whole numbers only. kg, l: up to 3 decimals.
 */
export function parseQtyInput(s: string, unit: Unit): number | null {
  const t = s.trim().replace(/,/g, '');
  const re = isDecimalUnit(unit) ? /^(\d+(\.\d{0,3})?|\.\d{1,3})$/ : /^\d+$/;
  if (!re.test(t)) return null;
  const [whole = '', frac = ''] = t.split('.');
  const total = (whole === '' ? 0 : Number(whole)) * 1000 + Number(frac.padEnd(3, '0') || '0');
  return Number.isSafeInteger(total) ? total : null;
}
