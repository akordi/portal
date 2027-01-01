import { describe, it, expect } from 'vitest';
import { activeCueAt, transposedRows } from '@/utils/playAlongLyrics';

describe('activeCueAt', () => {
  const cues = [{ start: 2, end: 4 }, null, { start: 4, end: 6 }];

  it('finds the cue whose window holds the time', () => {
    expect(activeCueAt(cues, 2)).toBe(0);
    expect(activeCueAt(cues, 4)).toBe(2);
    expect(activeCueAt(cues, 5.9)).toBe(2);
  });

  it('is -1 outside every window', () => {
    expect(activeCueAt(cues, 0)).toBe(-1);
    expect(activeCueAt(cues, 6)).toBe(-1);
  });
});

describe('transposedRows', () => {
  const chord = (text, cue) => ({ text, cue });
  const plain = (text) => ({ text, cue: null });
  const line = (row) => row.chords.map((piece) => piece.text).join('');
  const lyrics = [plain('Latvija, Tu mana')];
  const rows = [
    { chords: [chord('E', 0), plain('    '), chord('A#', 1), plain('  '), chord('H7', 2)], lyrics },
  ];

  it('returns the rows as they are when not transposed', () => {
    expect(transposedRows(rows, 0)).toBe(rows);
  });

  it('moves every chord and leaves the lyrics alone', () => {
    const [row] = transposedRows(rows, 2);
    expect(row.chords.filter((piece) => piece.cue !== null).map((piece) => piece.text)).toEqual([
      'F#',
      'C',
      'C#7',
    ]);
    expect(row.lyrics).toBe(lyrics);
  });

  it('keeps the chords over their columns when a name changes length', () => {
    expect(line(rows[0])).toBe('E    A#  H7');
    expect(line(transposedRows(rows, 2)[0])).toBe('F#   C   C#7');
  });

  it('always leaves a space between two chords', () => {
    const tight = [{ chords: [chord('E', 0), plain(' '), chord('A', 1)], lyrics }];
    expect(line(transposedRows(tight, 2)[0])).toBe('F# B');
  });

  it('leaves text that is not a chord as written', () => {
    const labelled = [{ chords: [plain('Intro: ['), chord('E', 0), plain('] x2')], lyrics: [] }];
    expect(line(transposedRows(labelled, 1)[0])).toBe('Intro: [F] x2');
  });
});
