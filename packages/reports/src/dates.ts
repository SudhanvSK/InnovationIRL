// Pure calendar math on YYYY-MM-DD and YYYY-MM keys (UTC only, never local time).
export type ReportLang = 'en' | 'kn' | 'hi';

const MONTHS: Record<ReportLang, readonly string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  kn: ['ಜನವರಿ', 'ಫೆಬ್ರವರಿ', 'ಮಾರ್ಚ್', 'ಏಪ್ರಿಲ್', 'ಮೇ', 'ಜೂನ್', 'ಜುಲೈ', 'ಆಗಸ್ಟ್', 'ಸೆಪ್ಟೆಂಬರ್', 'ಅಕ್ಟೋಬರ್', 'ನವೆಂಬರ್', 'ಡಿಸೆಂಬರ್'],
  hi: ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'],
};

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** Shift a YYYY-MM-DD key by n days (positive or negative). */
export function shiftDay(dayKey: string, n: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!m) return dayKey;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n));
  return d.toISOString().slice(0, 10);
}

/** Shift a YYYY-MM key by n months (positive or negative). */
export function shiftMonth(monthKey: string, n: number): string {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!m) return monthKey;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

/** All YYYY-MM-DD day keys of a YYYY-MM month in ascending order. */
export function daysOfMonth(monthKey: string): string[] {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!m) return [];
  const year = Number(m[1]);
  const month = Number(m[2]);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days: string[] = [];
  for (let d = 1; d <= lastDay; d++) {
    days.push(`${m[1]}-${m[2]}-${pad2(d)}`);
  }
  return days;
}

/** Localized short day label: '12 Dec' | '12 ಡಿಸೆಂಬರ್' | '12 दिसंबर'. */
export function dayLabel(dayKey: string, lang: ReportLang): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!m) return dayKey;
  const monthName = MONTHS[lang][Number(m[2]) - 1];
  if (!monthName) return dayKey;
  return `${Number(m[3])} ${monthName}`;
}
