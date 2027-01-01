import { describe, it, expect } from 'vitest';
import { activeCueAt, cueWindows, sheetRows } from '@/utils/lyricsSync';

// Two-second chords, one after another, from the given start.
const timeline = (labels, start = 0) =>
  labels.map((label, n) => ({ label, start: start + n * 2, end: start + n * 2 + 2 }));
const starts = (windows) => windows.map((window) => window && window.start);

describe('sheetRows', () => {
  it('pairs a chord line with the lyric line under it, cut at the chord columns', () => {
    const [row] = sheetRows('   <b>D</b>    <b>G</b>\nOu, Latvija, Tu');
    expect(row.chords).toEqual([
      { text: '   ', cue: null },
      { text: 'D', cue: 0 },
      { text: '    ', cue: null },
      { text: 'G', cue: 1 },
    ]);
    expect(row.lyrics).toEqual([
      { text: 'Ou,', cue: null },
      { text: ' Latv', cue: 0 },
      { text: 'ija, Tu', cue: 1 },
    ]);
  });

  it('numbers the chords through the whole sheet and keeps plain lines as text', () => {
    const rows = sheetRows('Intro: <b>D</b> <b>A</b>\r\n\r\nPiedz:\n<b>G</b>\nla');
    expect(rows.map((row) => row.chords.filter((piece) => piece.cue !== null).length)).toEqual([
      2, 0, 0, 1,
    ]);
    expect(rows[0].lyrics).toEqual([]);
    expect(rows[1].lyrics).toEqual([{ text: '', cue: null }]);
    expect(rows[2].lyrics).toEqual([{ text: 'Piedz:', cue: null }]);
    expect(rows[3].chords).toEqual([{ text: 'G', cue: 2 }]);
    expect(rows[3].lyrics).toEqual([{ text: 'la', cue: 2 }]);
  });

  it('does not take another chord line or an empty line for lyrics', () => {
    const rows = sheetRows('<b>D</b>\n<b>G</b>\n\nla');
    expect(rows.map((row) => row.lyrics.map((piece) => piece.text).join(''))).toEqual([
      '',
      '',
      '',
      'la',
    ]);
  });

  it('drops markup from the text and leaves lyrics shorter than a chord column alone', () => {
    const [row] = sheetRows('<b>D</b>      <b>G</b>\n<i>la</i>');
    expect(row.lyrics).toEqual([{ text: 'la', cue: 0 }]);
  });

  it('shows entities as the characters they stand for', () => {
    const [row] = sheetRows('       <b>D</b>\nRock &amp; roll');
    expect(row.lyrics).toEqual([
      { text: 'Rock & ', cue: null },
      { text: 'roll', cue: 0 },
    ]);
  });
});

describe('cueWindows', () => {
  it('times every chord of a sheet that matches the recording', () => {
    const rows = sheetRows('<b>D</b> <b>Hm7</b>\nla la\n<b>G</b> <b>A</b>\nla la');
    expect(cueWindows(rows, timeline(['D', 'Bm', 'G', 'A']))).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 4 },
      { start: 4, end: 6 },
      { start: 6, end: 8 },
    ]);
  });

  it('skips the intro, solos and no-chord stretches the sheet does not write out', () => {
    const rows = sheetRows(
      '<b>D</b> <b>G</b>\nla la\n<b>D</b> <b>A</b>\nla la\n<b>D</b> <b>G</b>\nla la'
    );
    const segments = timeline(['N', 'Em', 'D', 'G', 'Em', 'D', 'A', 'D', 'G', 'N']);
    expect(starts(cueWindows(rows, segments))).toEqual([4, 6, 10, 12, 14, 16]);
  });

  it('shares one long recording chord between a repeated sheet chord', () => {
    const rows = sheetRows('<b>G</b> <b>D</b>\nla la\n<b>D</b> <b>A</b>\nla la');
    expect(cueWindows(rows, timeline(['G', 'D', 'A']))).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 3 },
      { start: 3, end: 4 },
      { start: 4, end: 6 },
    ]);
  });

  it('leaves a sheet chord the recording lacks without a time', () => {
    const line = '<b>D</b> <b>G</b> <b>A</b> <b>D</b> <b>G</b>\n';
    const rows = sheetRows(`${line}${line}<b>F</b>`);
    const windows = cueWindows(rows, timeline(['D', 'G', 'A', 'D', 'G', 'D', 'G', 'A', 'D', 'G']));
    expect(windows).toHaveLength(11);
    expect(windows[10]).toBeNull();
    expect(windows.slice(0, 10).every(Boolean)).toBe(true);
  });

  it('highlights a section sung several times the first time it is sung', () => {
    const rows = sheetRows('<b>D</b> <b>G</b> <b>A</b>\nla la la');
    expect(starts(cueWindows(rows, timeline(['D', 'G', 'A', 'D'])))).toEqual([0, 2, 4]);
  });

  it('gives up when the recording plays a section once more than written, at an unknown place', () => {
    const block = '<b>G</b> <b>D</b>\nla la\n<b>A</b> <b>D</b>\nla la\n';
    const recording = timeline(Array(5).fill(['G', 'D', 'A', 'D']).flat());
    expect(cueWindows(sheetRows(block.repeat(4)), recording)).toBeNull();
  });

  it('leaves a sheet chord that fits two places equally well without a time', () => {
    const rows = sheetRows(
      '<b>C</b>\nla\n<b>E</b> <b>F</b> <b>G</b> <b>A</b> <b>Dm</b> <b>Em</b> <b>Am</b> <b>Gm</b> <b>Fm</b>\nla'
    );
    const recording = timeline(['C', 'D', 'C', 'E', 'F', 'G', 'A', 'Dm', 'Em', 'Am', 'Gm', 'Fm']);
    const windows = cueWindows(rows, recording);
    expect(windows[0]).toBeNull();
    expect(starts(windows.slice(1))).toEqual([6, 8, 10, 12, 14, 16, 18, 20, 22]);
  });

  it('leaves a repeated sheet chord untimed when it may or may not share a recording chord', () => {
    // The second B fits the first recording B or the one after the C.
    const rows = sheetRows(
      '<b>B</b>\nla\n<b>B</b>\nla\n<b>B</b> <b>B</b> <b>A</b> <b>E</b> <b>F</b> <b>G</b> <b>D</b> <b>Em</b> <b>Am</b> <b>Dm</b>\nla'
    );
    const recording = timeline(['B', 'C', 'B', 'A', 'E', 'F', 'G', 'D', 'Em', 'Am', 'Dm']);
    const windows = cueWindows(rows, recording);
    expect(windows[1]).toBeNull();
    expect(windows.filter(Boolean)).toHaveLength(11);
  });

  it('does not count bold text that is not a chord', () => {
    const rows = sheetRows('<b>Piedz.</b>\n<b>D</b> <b>G</b>\nla la');
    expect(cueWindows(rows, timeline(['D', 'G']))).toEqual([
      null,
      { start: 0, end: 2 },
      { start: 2, end: 4 },
    ]);
    expect(cueWindows(sheetRows('<b>Piedz.</b>'), timeline(['Xyz']))).toBeNull();
  });

  it('gives up when too little of the sheet is in the recording', () => {
    const rows = sheetRows('<b>D</b> <b>G</b> <b>A</b> <b>E</b>\nla la la la');
    expect(cueWindows(rows, timeline(['D', 'G', 'C', 'F']))).toBeNull();
  });

  it('gives up when the sheet writes out too little of the recording', () => {
    const rows = sheetRows('<b>D</b> <b>G</b>\nla la');
    expect(cueWindows(rows, timeline(['D', 'G', 'D', 'G', 'D', 'G', 'D', 'G']))).toBeNull();
  });

  it('gives up without chords on either side', () => {
    expect(cueWindows(sheetRows('la la'), timeline(['D']))).toBeNull();
    expect(cueWindows(sheetRows('<b>D</b>\nla'), timeline(['N']))).toBeNull();
    expect(cueWindows(sheetRows('<b>D</b>\nla'), undefined)).toBeNull();
  });
});

describe('activeCueAt', () => {
  const windows = [{ start: 2, end: 4 }, null, { start: 4, end: 6 }];

  it('finds the cue whose window holds the time', () => {
    expect(activeCueAt(windows, 2)).toBe(0);
    expect(activeCueAt(windows, 4)).toBe(2);
    expect(activeCueAt(windows, 5.9)).toBe(2);
  });

  it('is -1 outside every window', () => {
    expect(activeCueAt(windows, 0)).toBe(-1);
    expect(activeCueAt(windows, 6)).toBe(-1);
  });
});
