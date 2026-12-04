import { test } from 'node:test';
import assert from 'node:assert/strict';
import { en } from '../src/i18n/en.ts';
import { LOCALES, catalogs, detectLocale, formatBytes, matchLocale, setLocale, t, type Plural } from '../src/i18n/index.ts';

const placeholders = (s: string) => new Set(Array.from(s.matchAll(/\{(\w+)\}/g), (m) => m[1]));
const sorted = (set: Set<string>) => [...set].sort().join(',');
const enEntries = Object.entries(en) as [string, string | Plural][];

for (const locale of LOCALES) {
  test(`${locale}: same keys as English`, () => {
    const keys = Object.keys(catalogs[locale]).sort();
    assert.deepEqual(keys, Object.keys(en).sort());
  });

  test(`${locale}: placeholders, plurals and brand names match English`, () => {
    const pr = new Intl.PluralRules(locale);
    const needed = pr.resolvedOptions().pluralCategories;
    for (const [key, source] of enEntries) {
      const value = (catalogs[locale] as Record<string, string | Plural>)[key];
      if (typeof source === 'string') {
        assert.equal(typeof value, 'string', `${locale} ${key} should be a string`);
        const text = value as string;
        assert.ok(text.trim().length > 0, `${locale} ${key} is empty`);
        assert.equal(sorted(placeholders(text)), sorted(placeholders(source)), `${locale} ${key} placeholders`);
        if (source.includes('DeezPDF')) assert.ok(text.includes('DeezPDF'), `${locale} ${key} must keep "DeezPDF"`);
      } else {
        assert.equal(typeof value, 'object', `${locale} ${key} should be plural`);
        const plural = value as Plural;
        assert.ok(plural.other, `${locale} ${key} needs "other"`);
        for (const category of needed) {
          if (category === 'zero' || category === 'two') continue;
          const text = plural[category as keyof Plural] ?? plural.other;
          assert.equal(sorted(placeholders(text)), sorted(placeholders(source.other)), `${locale} ${key}.${category} placeholders`);
        }
      }
    }
  });
}

test('device languages map to supported locales', () => {
  assert.equal(matchLocale('de-AT'), 'de');
  assert.equal(matchLocale('es-ES'), 'es');
  assert.equal(matchLocale('es-MX'), 'es');
  assert.equal(matchLocale('pt-PT'), 'pt-BR');
  assert.equal(matchLocale('zh-TW'), 'zh-Hant');
  assert.equal(matchLocale('zh-Hant-HK'), 'zh-Hant');
  assert.equal(matchLocale('zh-CN'), 'zh-Hans');
  assert.equal(matchLocale('zh_Hans_SG'), 'zh-Hans');
  assert.equal(matchLocale('hi-IN'), 'hi');
  assert.equal(matchLocale('af-ZA'), undefined);
  assert.equal(detectLocale(['af-ZA', 'ja-JP', 'en-GB']), 'ja');
  assert.equal(detectLocale(['af-ZA']), 'en');
});

test('t() fills placeholders, picks plurals and formats numbers per locale', () => {
  setLocale('en');
  assert.equal(t('library.count', { count: 1 }), '1 PDF');
  assert.equal(t('library.count', { count: 1200 }), '1,200 PDFs');
  assert.equal(t('toast.added', { name: 'Dune' }), 'Added “Dune” to your library');
  assert.equal(formatBytes(1536), '1.5 KB');
  setLocale('de');
  assert.equal(t('library.count', { count: 1200 }), '1.200 PDFs');
  assert.equal(formatBytes(1536), '1,5 KB');
  setLocale('ja');
  assert.equal(t('library.count', { count: 3 }), '3件のPDF');
  setLocale('en');
});
