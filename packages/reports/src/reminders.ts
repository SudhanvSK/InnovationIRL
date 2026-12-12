// Reminder text and demo UPI link builder (Track D task D5). Pure TypeScript over CustomerStatement.
import { dayKeyIST, formatPaise, formatQty, type CustomerStatement } from '@khata/core';
import { dayLabel } from './dates';

export type ReminderLang = 'en' | 'kn' | 'hi';
export type ReminderOptions = { lang: ReminderLang; includeUpi: boolean; maxItems?: number };
export type Reminder = { text: string; upiLink: string | null; lang: ReminderLang };

const TEMPLATES = {
  en: {
    greeting: 'Namaskara {name},',
    intro: 'This is a payment reminder from {shop}.',
    due: 'Amount due as of {date}: {amount}',
    advance: 'You have an advance of {amount} with us as of {date}.',
    noDue: 'You have no amount due as of {date}. Thank you!',
    recent: 'Recent entries:',
    sale: '{date}: {items} = {amount}',
    payment: '{date}: Paid {amount}',
    adjustment: '{date}: Balance adjusted {amount}',
    more: '+{n} more',
    upi: 'Pay by UPI (demo link): {link}',
    thanks: 'Thank you.',
  },
  kn: {
    greeting: 'ನಮಸ್ಕಾರ {name},',
    intro: 'ಇದು {shop} ಕಡೆಯಿಂದ ಬಾಕಿ ಪಾವತಿಯ ನೆನಪು.',
    due: '{date} ರಂತೆ ಬಾಕಿ ಮೊತ್ತ: {amount}',
    advance: '{date} ರಂತೆ ನಮ್ಮಲ್ಲಿ ನಿಮ್ಮ ಮುಂಗಡ ಮೊತ್ತ: {amount}',
    noDue: '{date} ರಂತೆ ನಿಮ್ಮ ಯಾವುದೇ ಬಾಕಿ ಇಲ್ಲ. ಧನ್ಯವಾದಗಳು!',
    recent: 'ಇತ್ತೀಚಿನ ವಹಿವಾಟುಗಳು:',
    sale: '{date}: {items} = {amount}',
    payment: '{date}: ಪಾವತಿಸಿದ್ದು {amount}',
    adjustment: '{date}: ಬಾಕಿ ಹೊಂದಾಣಿಕೆ {amount}',
    more: '+{n} ಇನ್ನಷ್ಟು',
    upi: 'UPI ಮೂಲಕ ಪಾವತಿಸಿ (ಡೆಮೊ ಲಿಂಕ್): {link}',
    thanks: 'ಧನ್ಯವಾದಗಳು.',
  },
  hi: {
    greeting: 'नमस्ते {name} जी,',
    intro: 'यह {shop} की ओर से बकाया भुगतान की याद है।',
    due: '{date} तक बकाया राशि: {amount}',
    advance: '{date} तक हमारे पास आपकी अग्रिम राशि: {amount}',
    noDue: '{date} तक आपका कोई बकाया नहीं है। धन्यवाद!',
    recent: 'हाल के लेन-देन:',
    sale: '{date}: {items} = {amount}',
    payment: '{date}: भुगतान मिला {amount}',
    adjustment: '{date}: बकाया समायोजन {amount}',
    more: '+{n} और',
    upi: 'UPI से भुगतान करें (डेमो लिंक): {link}',
    thanks: 'धन्यवाद।',
  },
} as const;

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? vars[k]! : m));
}

function formatSignedPaise(paise: number): string {
  if (paise > 0) return `+${formatPaise(paise)}`;
  return formatPaise(paise);
}

function formatEntryLine(
  entry: CustomerStatement['entries'][number],
  lang: ReminderLang,
): string {
  const tmpl = TEMPLATES[lang];
  const date = dayLabel(entry.dayKey, lang);
  if (entry.kind === 'sale') {
    const shown = entry.lines.slice(0, 3).map((l) => `${l.name} ${formatQty(l.qtyMilli, l.unit)}`);
    let items = shown.join(', ');
    if (entry.lines.length > 3) {
      items = `${items} ${fill(tmpl.more, { n: String(entry.lines.length - 3) })}`;
    }
    return `- ${fill(tmpl.sale, { date, items, amount: formatPaise(entry.amountPaise) })}`;
  }
  if (entry.kind === 'payment') {
    return `- ${fill(tmpl.payment, { date, amount: formatPaise(Math.abs(entry.amountPaise)) })}`;
  }
  return `- ${fill(tmpl.adjustment, { date, amount: formatSignedPaise(entry.amountPaise) })}`;
}

/** Build a simulated upi://pay link using exact integer paise math. */
export function buildUpiLink(p: { upiId: string; payeeName: string; amountPaise: number; note: string }): string {
  const abs = Math.max(0, Math.round(p.amountPaise));
  const am = `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
  return `upi://pay?pa=${p.upiId}&pn=${encodeURIComponent(p.payeeName)}&am=${am}&cu=INR&tn=${encodeURIComponent(p.note)}`;
}

/** Build an itemized, single-customer payment reminder in en, kn, or hi. Never includes phones, IDs, or notes. */
export function buildReminder(s: CustomerStatement, opts: ReminderOptions): Reminder {
  const { lang } = opts;
  const tmpl = TEMPLATES[lang];
  const maxItems = opts.maxItems ?? 5;
  const asOfDate = dayLabel(dayKeyIST(s.asOf), lang);

  const lines: string[] = [
    fill(tmpl.greeting, { name: s.customer.name }),
    fill(tmpl.intro, { shop: s.shop.name }),
  ];

  if (s.balancePaise > 0) {
    lines.push(fill(tmpl.due, { date: asOfDate, amount: formatPaise(s.balancePaise) }));
  } else if (s.balancePaise < 0) {
    lines.push(fill(tmpl.advance, { date: asOfDate, amount: formatPaise(-s.balancePaise) }));
  } else {
    lines.push(fill(tmpl.noDue, { date: asOfDate }));
  }

  const recentEntries = maxItems > 0 ? [...s.entries].sort((a, b) => b.at - a.at).slice(0, maxItems) : [];
  if (recentEntries.length > 0) {
    lines.push(tmpl.recent);
    for (const entry of recentEntries) {
      lines.push(formatEntryLine(entry, lang));
    }
  }

  let upiLink: string | null = null;
  if (opts.includeUpi && s.shop.upiId && s.balancePaise > 0) {
    upiLink = buildUpiLink({
      upiId: s.shop.upiId,
      payeeName: s.shop.name,
      amountPaise: s.balancePaise,
      note: 'Khata payment',
    });
    lines.push(fill(tmpl.upi, { link: upiLink }));
  }

  lines.push(tmpl.thanks);
  lines.push(s.shop.name);

  return { text: lines.join('\n'), upiLink, lang };
}
