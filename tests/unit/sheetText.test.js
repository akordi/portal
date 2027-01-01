import { describe, it, expect } from 'vitest';
import sheetText from '@/utils/sheetText';

describe('sheetText', () => {
  it('leaves out markup and keeps the text', () => {
    expect(sheetText('<p class="text-muted">Piezīme: <a href="/x">te</a></p>')).toBe('Piezīme: te');
  });

  it('shows entities as the characters they stand for', () => {
    expect(sheetText('Rock &amp; roll &lt;3&nbsp;&#39;la&#39; &quot;la&quot;')).toBe(
      'Rock & roll <3 \'la\' "la"'
    );
  });

  it('keeps text that only looks like an entity', () => {
    expect(sheetText('A & B &unknown; C')).toBe('A & B &unknown; C');
  });
});
