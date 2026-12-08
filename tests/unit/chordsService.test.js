import { describe, it, expect } from 'vitest';
import chordsService from '@/services/chordsService';

describe('chordsService.transpose', () => {
  it('transposes H chords and keeps H spelling', () => {
    expect(chordsService.transpose('Hm G D A', 2)).toBe('<b>C#m</b> <b>A</b> <b>E</b> <b>H</b>');
    expect(chordsService.transpose('Hm G D A', 0)).toBe('<b>Hm</b> <b>G</b> <b>D</b> <b>A</b>');
  });

  it('handles H as a slash bass and in brackets', () => {
    expect(chordsService.transpose('[E/H]la', 1)).toBe('[<b>F/C</b>]la');
  });

  it('leaves lyrics starting with H untouched', () => {
    expect(chordsService.transpose('H7\nHello Hm', 0)).toBe('<b>H7</b>\nHello <b>Hm</b>');
  });

  it('transposes chords in round brackets and keeps the brackets', () => {
    expect(chordsService.transpose('C  (G)  Am', 2)).toBe('<b>D</b>  (<b>A</b>)  <b>Bm</b>');
    expect(chordsService.transpose('(Em)Am (H7)', 0)).toBe('(<b>Em</b>)<b>Am</b> (<b>H7</b>)');
  });

  it('restores parentheses on the right line of a multi-line body', () => {
    expect(chordsService.transpose('[G]la (C)\r\n(Am) [D]\r', 2)).toBe(
      '[<b>A</b>]la (<b>D</b>)\r\n(<b>Bm</b>) [<b>E</b>]\r'
    );
  });

  it('leaves non-chord parentheses and square brackets alone', () => {
    expect(chordsService.transpose('[C]la (2x) (Am', 2)).toBe('[<b>D</b>]la (2x) (Am');
    expect(chordsService.transpose('(Mīl) [G] (G)', 2)).toBe('(Mīl) [<b>A</b>] (<b>A</b>)');
  });

  it('keeps B spelling for songs without H', () => {
    expect(chordsService.transpose('A E', 2)).toBe('<b>B</b> <b>F#</b>');
  });
});
