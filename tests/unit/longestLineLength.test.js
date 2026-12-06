import { describe, expect, it } from 'vitest';
import longestLineLength from '@/utils/longestLineLength';

describe('longestLineLength', () => {
  it('counts the longest line', () => {
    expect(longestLineLength('Am  F\r\nBēdu, manu lielu bēdu,\nla')).toBe(22);
  });

  it('ignores markup and counts an entity as one character', () => {
    expect(longestLineLength('<b>Am</b>  <b>F</b>\nRock &amp; roll')).toBe(11);
  });

  it('ignores trailing whitespace but keeps leading and inner spaces', () => {
    expect(longestLineLength('  Am   F      \r\nla  \t\n      ')).toBe(8);
  });

  it('is 0 for a missing body', () => {
    expect(longestLineLength(undefined)).toBe(0);
    expect(longestLineLength('')).toBe(0);
  });
});
