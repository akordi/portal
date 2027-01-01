import sheetText from '@/utils/sheetText';

// A chord the transposer marked up inside ChordPro square brackets.
const BRACKET_CHORD = /\[<b>([^<]+)<\/b>\]/;
const WORD = /\p{L}{2}/u;

// Columns the text takes on screen.
function width(html) {
  return [...sheetText(html)].length;
}

function liftLine(line) {
  // Text and chords in turn; the text after each chord sits at 2, 4, ...
  const parts = line.split(BRACKET_CHORD);
  const hasLyrics = parts.some((part, n) => n >= 2 && n % 2 === 0 && WORD.test(part));
  if (!hasLyrics) {
    return line;
  }
  let chords = '';
  let chordsWidth = 0;
  let lyrics = parts[0];
  for (let i = 1; i < parts.length; i += 2) {
    const chord = parts[i];
    let text = parts[i + 1];
    // A chord written between two words leaves one space there, not two.
    if (/(^|\s)$/.test(lyrics) && text.startsWith(' ')) {
      text = text.slice(1);
    }
    // Chords too close to fit side by side push the lyrics apart; inside a
    // word the gap is hyphenated.
    const gap = chords ? Math.max(0, chordsWidth + 1 - width(lyrics)) : 0;
    const insideWord = /\S$/.test(lyrics) && /^\S/.test(text);
    lyrics += (insideWord ? '-' : ' ').repeat(gap);
    const column = width(lyrics);
    chords += `${' '.repeat(column - chordsWidth)}<b>${chord}</b>`;
    chordsWidth = column + chord.length;
    lyrics += text;
  }
  return `${chords}\n${lyrics}`;
}

/**
 * Moves ChordPro chords ("Lat[D]vija") of a marked-up sheet onto a line of
 * their own above the lyrics, each chord over the syllable it was written
 * before, so the sheet reads like one written as chords over lyrics. A line
 * with no words after a chord is a chord line already and stays as written.
 */
export default function chordsAboveLyrics(markup) {
  return markup.split('\n').map(liftLine).join('\n');
}
