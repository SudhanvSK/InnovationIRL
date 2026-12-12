// Dates in India Standard Time (UTC+05:30, no daylight saving). No Intl: same output on phone, server and tests.

const IST_OFFSET_MS = 330 * 60 * 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function ist(ms: number): Date {
  return new Date(ms + IST_OFFSET_MS); // read with getUTC* getters only
}
const pad2 = (n: number) => String(n).padStart(2, '0');

/** "2026-12-12" (IST calendar day). */
export function dayKeyIST(ms: number): string {
  const d = ist(ms);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** "2026-12" (IST calendar month). */
export function monthKeyIST(ms: number): string {
  return dayKeyIST(ms).slice(0, 7);
}

/** "12 Dec, 3:05 PM" (IST). */
export function formatDateTime(ms: number): string {
  const d = ist(ms);
  const h24 = d.getUTCHours();
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const ampm = h24 < 12 ? 'AM' : 'PM';
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${h12}:${pad2(d.getUTCMinutes())} ${ampm}`;
}

/** "2026-12-12" -> "12 Dec 2026". Returns the input unchanged if it is not a day key. */
export function formatDay(dayKey: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!m) return dayKey;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? '?'} ${m[1]}`;
}

/** Start of an IST day in UTC ms ("2026-12-12" -> ms at 00:00 IST). */
export function dayStartIST(dayKey: string): number {
  const [y, mo, d] = dayKey.split('-').map(Number);
  return Date.UTC(y ?? 1970, (mo ?? 1) - 1, d ?? 1) - IST_OFFSET_MS;
}
