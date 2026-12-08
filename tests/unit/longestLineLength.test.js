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

  it('advances a tab to the next 8-column stop', () => {
    expect(longestLineLength('G\t    C\t\t G')).toBe(26);
    expect(longestLineLength('\t\tAm')).toBe(18);
    expect(longestLineLength('<b>G</b>\tC')).toBe(9);
  });

  it('is 0 for a missing body', () => {
    expect(longestLineLength(undefined)).toBe(0);
    expect(longestLineLength('')).toBe(0);
  });
});
