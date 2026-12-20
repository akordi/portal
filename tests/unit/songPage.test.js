import { describe, expect, it } from 'vitest';
import { MAX_TITLE_LENGTH, songDocumentTitle, withTitleSuffix } from '@/utils/songPage';

const t = (key) =>
  ({
    'pages.songView.titleSuffix': 'akordi un vārdi',
    'pages.songView.titleSuffixLyrics': 'vārdi',
  })[key];

const song = (artist, title) => ({ title, mainArtist: { title: artist } });

describe('song document title', () => {
  it('adds the chords suffix when the song has chords', () => {
    expect(songDocumentTitle(song('Vilki', 'Bunkurs 13'), true, t)).toBe(
      'Vilki - Bunkurs 13 – akordi un vārdi'
    );
  });

  it('only promises lyrics for a song without chords', () => {
    expect(songDocumentTitle(song('Tautasdziesma', 'Div dūjiņas'), false, t)).toBe(
      'Tautasdziesma - Div dūjiņas – vārdi'
    );
  });

  it('leaves a title that would no longer fit without the suffix', () => {
    const long = song('Franz Xaver Gruber', 'Klusa nakts, svēta nakts (3 balsīm)');
    expect(songDocumentTitle(long, true, t)).toBe(
      'Franz Xaver Gruber - Klusa nakts, svēta nakts (3 balsīm)'
    );
  });

  it('keeps a suffixed title at the limit', () => {
    const base = 'x'.repeat(MAX_TITLE_LENGTH - ' – vārdi'.length);
    expect(withTitleSuffix(base, 'vārdi')).toHaveLength(MAX_TITLE_LENGTH);
    expect(withTitleSuffix(`${base}x`, 'vārdi')).toBe(`${base}x`);
  });
});
