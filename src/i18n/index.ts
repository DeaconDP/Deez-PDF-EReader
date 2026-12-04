/**
 * Tiny i18n layer: typed dictionaries, `t()` with `{placeholders}` and CLDR
 * plurals, Intl number formatting, and <html lang>. The locale comes from the
 * device (navigator.languages); anything missing falls back to English.
 *
 * No DOM access at import time, so lib code that uses it still runs under
 * `node --test`.
 */
import { en } from './en.ts';
import { de } from './locales/de.ts';
import { es } from './locales/es.ts';
import { fr } from './locales/fr.ts';
import { hi } from './locales/hi.ts';
import { it } from './locales/it.ts';
import { ja } from './locales/ja.ts';
import { ko } from './locales/ko.ts';
import { nl } from './locales/nl.ts';
import { ptBR } from './locales/pt-BR.ts';
import { zhHans } from './locales/zh-Hans.ts';
import { zhHant } from './locales/zh-Hant.ts';

export type Plural = { zero?: string; one?: string; two?: string; few?: string; many?: string; other: string };
type Source = typeof en;
export type MessageKey = keyof Source;
/** Every locale has exactly the English keys; plural keys stay plural. */
export type Messages = { [K in MessageKey]: Source[K] extends string ? string : Plural };

export const LOCALES = ['en', 'de', 'es', 'fr', 'hi', 'it', 'ja', 'ko', 'nl', 'pt-BR', 'zh-Hans', 'zh-Hant'] as const;
export type Locale = (typeof LOCALES)[number];

export const catalogs: Record<Locale, Messages> = {
  en: en as Messages,
  de,
  es,
  fr,
  hi,
  it,
  ja,
  ko,
  nl,
  'pt-BR': ptBR,
  'zh-Hans': zhHans,
  'zh-Hant': zhHant,
};

/** Maps a BCP 47 tag ("de-AT", "zh-TW", "pt-PT", "es-ES") to a supported locale. */
export function matchLocale(tag: string | undefined | null): Locale | undefined {
  if (!tag) return undefined;
  const parts = tag.replace(/_/g, '-').split('-');
  const lang = parts[0].toLowerCase();
  const rest = parts.slice(1).map((p) => p.toLowerCase());
  if (lang === 'zh') {
    if (rest.includes('hant') || rest.some((p) => p === 'tw' || p === 'hk' || p === 'mo')) return 'zh-Hant';
    return 'zh-Hans';
  }
  if (lang === 'pt') return 'pt-BR';
  return (LOCALES as readonly string[]).includes(lang) ? (lang as Locale) : undefined;
}

/** First supported language in the person's preference list, else English. */
export function detectLocale(preferred?: readonly string[]): Locale {
  const list =
    preferred ??
    (typeof navigator !== 'undefined'
      ? navigator.languages?.length
        ? navigator.languages
        : [navigator.language]
      : []);
  for (const tag of list) {
    const match = matchLocale(tag);
    if (match) return match;
  }
  return 'en';
}

let current: Locale = detectLocale();
let pluralRules = new Intl.PluralRules(current);

export function getLocale(): Locale {
  return current;
}

export function setLocale(locale: Locale): void {
  current = locale;
  pluralRules = new Intl.PluralRules(locale);
}

type Params = Record<string, string | number>;

function fill(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params[name];
    if (value === undefined) return whole;
    return typeof value === 'number' ? formatNumber(value) : value;
  });
}

/** Translate `key` for the current locale, filling `{placeholders}`. */
export function t(key: MessageKey, params?: Params): string {
  const entry = catalogs[current][key] ?? (en as Messages)[key];
  if (typeof entry === 'string') return fill(entry, params);
  const count = typeof params?.count === 'number' ? params.count : 0;
  const category = pluralRules.select(count) as keyof Plural;
  return fill(entry[category] ?? entry.other, params);
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(current, options).format(value);
}

export function formatDate(value: Date | number, options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(current, options).format(value);
}

/** "1.5 MB" with a locale-aware decimal separator. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return t('unit.bytes', { n: bytes });
  const one = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
  if (bytes < 1024 * 1024) return t('unit.kb', { n: formatNumber(bytes / 1024, one) });
  return t('unit.mb', { n: formatNumber(bytes / (1024 * 1024), one) });
}

/** Sets <html lang> (and dir) so screen readers and fonts pick the right language. */
export function applyDocumentLocale(doc: Document = document): void {
  doc.documentElement.lang = current;
  doc.documentElement.dir = 'ltr';
}
