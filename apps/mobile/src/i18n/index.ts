// i18n (plan.md 8.9): t(key, englishFallback, params?). Missing keys fall back to English, never crash.
import { create } from 'zustand';
import { en } from './en';
import { hi } from './hi';
import { kn } from './kn';

export type Language = 'en' | 'kn' | 'hi';
const TABLES: Record<Language, Record<string, string>> = { en, kn, hi };

const useLangStore = create<{ lang: Language; setLang: (l: Language) => void }>((set) => ({
  lang: 'en',
  setLang: (lang) => set({ lang }),
}));

function interpolate(text: string, params?: Record<string, string | number>): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}

export function t(key: string, fallback: string, params?: Record<string, string | number>): string {
  const lang = useLangStore.getState().lang;
  return interpolate(TABLES[lang][key] ?? en[key] ?? fallback, params);
}

/** Use inside components: re-renders when the language changes. */
export function useT(): typeof t {
  const lang = useLangStore((s) => s.lang);
  return (key, fallback, params) => interpolate(TABLES[lang][key] ?? en[key] ?? fallback, params);
}

export function setLanguage(lang: Language): void {
  useLangStore.getState().setLang(lang);
}

export function useLanguage(): Language {
  return useLangStore((s) => s.lang);
}
