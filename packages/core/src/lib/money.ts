// Money is always integer paise (1 rupee = 100 paise). Never use floats for stored amounts.

const RUPEE = '₹';

/** Indian digit grouping: 1234567 -> "12,34,567". */
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  let rest = digits.slice(0, -3);
  const parts: string[] = [];
  while (rest.length > 2) {
    parts.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest.length > 0) parts.unshift(rest);
  return `${parts.join(',')},${last3}`;
}

/** 12345600 -> "₹1,23,456.00"; -50000 -> "-₹500.00". */
export function formatPaise(p: number): string {
  const sign = p < 0 ? '-' : '';
  const abs = Math.abs(Math.round(p));
  const rupees = Math.floor(abs / 100);
  const paise = abs % 100;
  return `${sign}${RUPEE}${groupIndian(String(rupees))}.${String(paise).padStart(2, '0')}`;
}

function oneDecimal(n: number): string {
  const s = (Math.round(n * 10) / 10).toFixed(1);
  return s.endsWith('.0') ? s.slice(0, -2) : s;
}

/** Short form for tight spaces: "₹950", "₹12.3K", "₹1.2L", "₹3.4Cr". */
export function formatPaiseShort(p: number): string {
  const sign = p < 0 ? '-' : '';
  const rupees = Math.abs(p) / 100;
  if (rupees < 1000) return `${sign}${RUPEE}${Math.round(rupees)}`;
  if (rupees < 100_000) return `${sign}${RUPEE}${oneDecimal(rupees / 1000)}K`;
  if (rupees < 10_000_000) return `${sign}${RUPEE}${oneDecimal(rupees / 100_000)}L`;
  return `${sign}${RUPEE}${oneDecimal(rupees / 10_000_000)}Cr`;
}

/**
 * Parse what the user typed in a rupee field to paise.
 * Accepts "1,234.5", "₹ 12", "Rs 40", ".5". Rejects negatives, more than 2 decimals, empty or junk: returns null.
 * Does not check limits: validate the result against LIMITS where it is used.
 */
export function parseRupeesInput(s: string): number | null {
  const cleaned = s.replace(/^\s*(₹|rs\.?|inr)\s*/i, '').replace(/[\s,]/g, '');
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(cleaned)) return null;
  const [whole = '', frac = ''] = cleaned.split('.');
  const rupees = whole === '' ? 0 : Number(whole);
  const paise = Number(frac.padEnd(2, '0') || '0');
  const total = rupees * 100 + paise;
  return Number.isSafeInteger(total) ? total : null;
}

/** Line total in paise for qty (in thousandths) times unit price, rounded half away from zero. */
export function lineTotalOf(qtyMilli: number, unitPricePaise: number): number {
  return Math.round((qtyMilli * unitPricePaise) / 1000);
}

export function sumPaise(values: readonly number[]): number {
  let total = 0;
  for (const v of values) total += v;
  return total;
}
