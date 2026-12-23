import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';
import lv from '@/locales/lv.json';
import lt from '@/locales/lt.json';
import ee from '@/locales/ee.json';
import es from '@/locales/es.json';

const sources = import.meta.glob('/src/**/*.{vue,js}', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const KEY = /(?:\$t|\bt)\(\s*'([\w-]+(?:\.[\w-]+)*)'/g;
const usedKeys = new Set(
  Object.values(sources).flatMap((source) => [...source.matchAll(KEY)].map((match) => match[1]))
);

describe.each(Object.entries({ lv, lt, ee, es }))('%s locale', (locale, messages) => {
  it('has every key used in the source', () => {
    const { te } = createI18n({ legacy: false, locale, messages: { [locale]: messages } }).global;

    expect(usedKeys.size).toBeGreaterThan(100);
    expect([...usedKeys].filter((key) => !te(key))).toEqual([]);
  });
});
