// Reminder text and UPI link (Track D task D5).
import type { CustomerStatement } from '@khata/core';

export type ReminderLang = 'en' | 'kn' | 'hi';
export type ReminderOptions = { lang: ReminderLang; includeUpi: boolean; maxItems?: number };
export type Reminder = { text: string; upiLink: string | null; lang: ReminderLang };

export function buildUpiLink(p: { upiId: string; payeeName: string; amountPaise: number; note: string }): string {
  void p;
  throw new Error('NOT_IMPLEMENTED: buildUpiLink (task D5)');
}

export function buildReminder(s: CustomerStatement, opts: ReminderOptions): Reminder {
  void s;
  void opts;
  throw new Error('NOT_IMPLEMENTED: buildReminder (task D5)');
}
