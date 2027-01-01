import { Chord, Transposer } from 'chord-transposer';

import chordsAboveLyrics from '@/utils/chordPro';

function hToB(token) {
  return token.replace(/^H/, 'B').replace(/\/H$/, '/B');
}

function isChord(token) {
  try {
    Chord.parse(token);
    return true;
  } catch {
    return false;
  }
}

function normalizeH(body) {
  let usesH = false;
  const normalized = body
    .split('\n')
    .map((line) =>
      line
        .split(/(\s+|-|]|\[)/g)
        .map((token) => {
          if (!/^H|\/H$/.test(token)) {
            return token;
          }
          const candidate = hToB(token);
          if (!isChord(candidate)) {
            return token;
          }
          usesH = true;
          return candidate;
        })
        .join('')
    )
    .join('\n');
  return { normalized, usesH };
}

// Round-bracket chords are swapped for square brackets so they get
// transposed; `parens` records, per line, which brackets to restore.
const PAREN_CHORD = /^\(([^()\s]+)\)/;

function bracketParenChords(body) {
  const parens = [];
  const bracketed = body
    .split('\n')
    .map((line) => {
      const flags = [];
      let out = '';
      for (let i = 0; i < line.length; i += 1) {
        const match = line[i] === '(' && line.slice(i).match(PAREN_CHORD);
        if (match && isChord(hToB(match[1]))) {
          out += `[${match[1]}]`;
          flags.push(true, true);
          i += match[0].length - 1;
        } else {
          if (line[i] === '[' || line[i] === ']') flags.push(false);
          out += line[i];
        }
      }
      parens.push(flags);
      return out;
    })
    .join('\n');
  return { bracketed, parens };
}

function restoreParens(line, flags) {
  let k = 0;
  return line.replace(/[[\]]/g, (bracket) => {
    const wasParen = flags[k];
    k += 1;
    if (!wasParen) return bracket;
    return bracket === '[' ? '(' : ')';
  });
}

function chordToString(chord, usesH) {
  if (!usesH) {
    return chord.toString();
  }
  const note = (n) => (n === 'B' || n === 'Cb' ? 'H' : n);
  const root = note(chord.root);
  return chord.bass ? `${root}${chord.suffix}/${note(chord.bass)}` : `${root}${chord.suffix}`;
}

export default {
  transpose(body, i) {
    const { bracketed, parens } = bracketParenChords(body);
    const { normalized, usesH } = normalizeH(bracketed);
    let transposer = Transposer.transpose(normalized);
    try {
      if (i >= 0) {
        transposer = transposer.up(i);
      } else {
        transposer = transposer.down(-i);
      }
      return transposer.tokens
        .map((line, n) =>
          restoreParens(
            line
              .map((token) => {
                if (typeof token === 'object') {
                  return `<b>${chordToString(token, usesH)}</b>`;
                }
                return token.toString();
              })
              .join(''),
            parens[n]
          )
        )
        .join('\n');
    } catch (err) {
      return body;
    }
  },

  /** The sheet as displayed: transposed, with every chord on a line above its lyrics. */
  render(body, i) {
    return chordsAboveLyrics(this.transpose(body, i));
  },

  extractChords(body) {
    const regExpMatchArray = body.match(/<b>(.*?)<\/b>/g);
    if (!regExpMatchArray) {
      return [];
    }
    return regExpMatchArray
      .map((val) => val.replace(/<\/?b>/g, ''))
      .filter((value, index, self) => self.indexOf(value) === index);
  },
};
