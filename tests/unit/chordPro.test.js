import { describe, it, expect } from 'vitest';
import chordsAboveLyrics from '@/utils/chordPro';
import chordsService from '@/services/chordsService';

describe('chordsAboveLyrics', () => {
  it('puts each chord above the syllable it was written before', () => {
    expect(chordsAboveLyrics('Ou, Latvi[<b>D</b>]ja, Tu [<b>G</b>]dzimtenīte [<b>D</b>]mana')).toBe(
      ['         <b>D</b>      <b>G</b>          <b>D</b>', 'Ou, Latvija, Tu dzimtenīte mana'].join(
        '\n'
      )
    );
  });

  it('leaves lines without bracketed chords as they are', () => {
    const sheet = '<b>Am</b>      <b>C</b>\nVārdi te\n[Piedz.] (<b>G</b>) [x2]\n';
    expect(chordsAboveLyrics(sheet)).toBe(sheet);
  });

  it('keeps one space where a chord stood between two words', () => {
    expect(chordsAboveLyrics('[<b>G</b>] Nesaki man [<b>D</b>] neko')).toBe(
      '<b>G</b>          <b>D</b>\nNesaki man neko'
    );
  });

  it('pushes the lyrics apart when chords are too close, hyphenating inside a word', () => {
    expect(
      chordsAboveLyrics('[<b>Hm</b>]Ga[<b>G</b>]vi[<b>F#m7</b>]lēju [<b>A</b>][<b>D</b>]nu')
    ).toBe('<b>Hm</b> <b>G</b> <b>F#m7</b> <b>A</b> <b>D</b>\nGa-vilēju   nu');
  });

  it('leaves a line with no words after a chord as written', () => {
    const sheet = [
      '[<b>Am</b>]      [<b>C</b>]',
      'Vārdi te  un te',
      'Intro: [<b>Am</b>] [<b>C</b>]',
      '| [<b>Am</b>] | [<b>C</b>] | x2',
    ].join('\r\n');
    expect(chordsAboveLyrics(sheet)).toBe(sheet);
  });

  it('measures the lyrics as they render, without tags and with entities as one column', () => {
    expect(chordsAboveLyrics('<i>R&amp;B</i> [<b>E</b>]la')).toBe(
      '    <b>E</b>\n<i>R&amp;B</i> la'
    );
  });
});

describe('chordsService.render', () => {
  it('transposes the sheet and lifts its ChordPro chords above the lyrics', () => {
    expect(chordsService.render('Lat[D]vi[Hm]ja\nA  E', 2)).toBe(
      '   <b>E</b> <b>C#m</b>\nLatvija\n<b>H</b>  <b>F#</b>'
    );
  });
});
