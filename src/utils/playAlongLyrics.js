// Pure helpers for the lyrics the API sends with a play-along song: sheet rows
// of `{ text, cue }` pieces, and a `{ start, end }` window in seconds per cue
// (null for a chord with no time of its own).
import { transposeChord } from '@/utils/chordName';

/**
 * The cue sounding at the given playback time, -1 when none is.
 * @param {Array<{start:number, end:number}|null>} cues
 * @param {number} time seconds
 * @returns {number}
 */
export function activeCueAt(cues, time) {
  return cues.findIndex((cue) => cue && time >= cue.start && time < cue.end);
}

// A chord name that gets longer or shorter takes the difference from the
// spaces after it, so the chords that follow stay over their syllables.
function transposedLine(pieces, semitones) {
  let grown = 0;
  return pieces.map((piece) => {
    if (piece.cue !== null) {
      const text = transposeChord(piece.text, semitones);
      grown += text.length - piece.text.length;
      return { ...piece, text };
    }
    const spaces = piece.text.length - piece.text.trimStart().length;
    if (spaces === 0) {
      return piece;
    }
    // Negative when the line got shorter; one space always stays.
    const taken = Math.min(grown, spaces - 1);
    grown -= taken;
    const text = taken < 0 ? ' '.repeat(-taken) + piece.text : piece.text.slice(taken);
    return { ...piece, text };
  });
}

/**
 * The sheet rows with their chords moved by the given number of semitones.
 * @param {Array<{chords:Array, lyrics:Array}>} rows
 * @param {number} semitones
 */
export function transposedRows(rows, semitones) {
  if (!semitones) {
    return rows;
  }
  return rows.map((row) => ({ ...row, chords: transposedLine(row.chords, semitones) }));
}
