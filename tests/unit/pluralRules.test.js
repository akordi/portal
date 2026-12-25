import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';
import pluralRules from '@/utils/pluralRules';
import lt from '@/locales/lt.json';

const { t } = createI18n({
  legacy: false,
  locale: 'lt',
  messages: { lt },
  pluralRules,
}).global;

describe('Lithuanian plurals', () => {
  it.each([
    [0, '0 dainų'],
    [1, '1 daina'],
    [2, '2 dainos'],
    [9, '9 dainos'],
    [10, '10 dainų'],
    [11, '11 dainų'],
    [19, '19 dainų'],
    [21, '21 daina'],
    [22, '22 dainos'],
    [30, '30 dainų'],
    [111, '111 dainų'],
    [121, '121 daina'],
  ])('%i songs', (count, expected) => {
    expect(t('pages.akordiSongView.addToList.songCount', count)).toBe(expected);
  });

  it('keeps the default rule for two-form messages', () => {
    const key = 'lx.shell.sessionExpiring.description';
    expect(t(key, 1)).toContain('1 sekundė');
    expect(t(key, 5)).toContain('5 sekundės');
  });
});
