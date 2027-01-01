// Pure helpers that tie a song's sheet to its recognised chord timeline, so
// the play-along can highlight the lyrics being sung. The chords written in
// the sheet are matched, in order, to the chords heard in the recording; each
// matched chord ("cue") then knows when it sounds.
import { chordHarmony, isNoChord } from '@/utils/chordName';
import sheetText from '@/utils/sheetText';

const CHORD = /<b>([^<]*)<\/b>/;

// The lyric line cut at the columns its chords stand over: each piece belongs
// to the chord above its start, the words before the first chord to none.
function lyricPieces(text, columns, firstCue) {
  const chars = [...text];
  const bounds = [0, ...columns, chars.length];
  const pieces = [];
  for (let k = 0; k <= columns.length; k += 1) {
    const piece = chars.slice(bounds[k], bounds[k + 1]).join('');
    if (piece) {
      pieces.push({ text: piece, cue: k === 0 ? null : firstCue + k - 1 });
    }
  }
  return pieces;
}

// A chord line as pieces, with the column each chord stands at.
function chordPieces(parts, firstCue) {
  const pieces = [];
  const columns = [];
  let column = 0;
  parts.forEach((part, n) => {
    const isChord = n % 2 === 1;
    const text = isChord ? part : sheetText(part);
    if (isChord) {
      pieces.push({ text, cue: firstCue + columns.length });
      columns.push(column);
    } else if (text) {
      pieces.push({ text, cue: null });
    }
    column += [...text].length;
  });
  return { pieces, columns };
}

/**
 * A rendered sheet (chordsService.render) as rows: a chord line together with
 * the lyric line under it, or a line of plain text. Both lines are lists of
 * `{ text, cue }` pieces; `cue` numbers the sheet's chords in reading order
 * and is null for text that belongs to no chord.
 * @param {string} markup
 * @returns {Array<{chords: Array<{text:string, cue:number|null}>, lyrics: Array<{text:string, cue:number|null}>}>}
 */
export function sheetRows(markup) {
  const lines = markup.split(/\r?\n/);
  const rows = [];
  let cue = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const parts = lines[i].split(CHORD);
    if (parts.length === 1) {
      rows.push({ chords: [], lyrics: [{ text: sheetText(lines[i]), cue: null }] });
    } else {
      const { pieces, columns } = chordPieces(parts, cue);
      const next = lines[i + 1] ?? '';
      const hasLyrics = next.trim() !== '' && !CHORD.test(next);
      rows.push({
        chords: pieces,
        lyrics: hasLyrics ? lyricPieces(sheetText(next), columns, cue) : [],
      });
      cue += columns.length;
      if (hasLyrics) {
        i += 1;
      }
    }
  }
  return rows;
}

// Whole numbers, so that equally good matchings score exactly the same.
const MATCH_SCORE = 20;
const SKIP_COST = 10;
// Recordings have intros, solos and repeats the sheet does not write out;
// they fall between lines, so unmatched recording chords cost little there.
const BETWEEN_LINES_COST = 1;
// Below these shares of matched chords the sheet and the recording are too
// far apart to trust the highlight: at least this much of the sheet must be
// heard, and at least this much of the recording must be written.
const MIN_SHEET_MATCHED = 0.9;
const MIN_RECORDING_MATCHED = 0.75;

function grid(rows, columns, value) {
  return Array.from({ length: rows }, () => new Array(columns).fill(value));
}

// For every sheet chord, the index of the recording chord it is matched to
// (-1 for none), in the in-order matching with the best score. A run of the
// same chord in the sheet may share one recording chord, since a recogniser
// hears a repeated chord as one long one.
//
// Several matchings can score the same: a recording that plays a section
// once more than the sheet writes it does not say which time is left out. A
// sheet chord that the earliest and the latest of them place differently is
// left unmatched.
function matchChords(written, heard) {
  const n = written.length;
  const m = heard.length;
  const gapCost = (i) => (i === n || written[i].startsLine ? BETWEEN_LINES_COST : SKIP_COST);
  // best[i][j]: the first i written chords against the first j heard ones;
  // matched[i][j]: the same, with written chord i matched to heard chord j.
  const best = grid(n + 1, m + 1, 0);
  const matched = grid(n + 1, m + 1, -Infinity);
  const shared = grid(n + 1, m + 1, false);
  for (let j = 1; j <= m; j += 1) {
    best[0][j] = best[0][j - 1] - gapCost(0);
  }
  for (let i = 1; i <= n; i += 1) {
    best[i][0] = best[i - 1][0] - SKIP_COST;
    for (let j = 1; j <= m; j += 1) {
      if (written[i - 1].harmony !== null && written[i - 1].harmony === heard[j - 1].harmony) {
        const repeats = i > 1 && written[i - 2].harmony === written[i - 1].harmony;
        const joined = repeats ? matched[i - 1][j] : -Infinity;
        shared[i][j] = joined > best[i - 1][j - 1];
        matched[i][j] = MATCH_SCORE + Math.max(joined, best[i - 1][j - 1]);
      }
      best[i][j] = Math.max(matched[i][j], best[i - 1][j] - SKIP_COST, best[i][j - 1] - gapCost(i));
    }
  }

  // Walks a best matching back from the end. Where it may either match or
  // pass over a recording chord, matching there gives the latest matching
  // and passing over gives the earliest.
  const walkBack = (latest) => {
    const heardIndex = new Array(n).fill(-1);
    let i = n;
    let j = m;
    let inRun = false;
    while (i > 0 && j > 0) {
      const canMatch = inRun || best[i][j] === matched[i][j];
      const canPass = !inRun && best[i][j] === best[i][j - 1] - gapCost(i);
      if (canPass && !(latest && canMatch)) {
        j -= 1;
      } else if (canMatch) {
        heardIndex[i - 1] = j - 1;
        inRun = shared[i][j];
        if (!inRun) {
          j -= 1;
        }
        i -= 1;
      } else {
        i -= 1;
      }
    }
    return heardIndex;
  };

  const latest = walkBack(true);
  return walkBack(false).map((index, cue) => (index === latest[cue] ? index : -1));
}

/**
 * When each chord of the sheet sounds: a `{ start, end }` window in seconds
 * per cue of `rows`, null for a chord that is not in the recording. Sheet
 * chords sharing one recording chord split its time evenly. Returns null when
 * the sheet and the timeline do not match well enough to follow along.
 * @param {ReturnType<typeof sheetRows>} rows
 * @param {Array<{start:number, end:number, label:string}>} segments
 * @returns {Array<{start:number, end:number}|null>|null}
 */
export function cueWindows(rows, segments) {
  const written = rows.flatMap((row) =>
    row.chords
      .filter((piece) => piece.cue !== null)
      .map((piece, n) => ({ harmony: chordHarmony(piece.text), startsLine: n === 0 }))
  );
  const heard = (segments ?? [])
    .filter((segment) => !isNoChord(segment.label))
    .map((segment) => ({ ...segment, harmony: chordHarmony(segment.label) }));
  // Bold text that is not a chord takes a cue number but is never matched.
  const chordCount = written.filter((chord) => chord.harmony !== null).length;
  if (chordCount === 0 || heard.length === 0) {
    return null;
  }

  const heardIndex = matchChords(written, heard);
  const matchedCues = heardIndex.filter((index) => index !== -1);
  if (
    matchedCues.length < MIN_SHEET_MATCHED * chordCount ||
    new Set(matchedCues).size < MIN_RECORDING_MATCHED * heard.length
  ) {
    return null;
  }

  return heardIndex.map((index, cue) => {
    if (index === -1) {
      return null;
    }
    const sharing = matchedCues.filter((other) => other === index).length;
    const position = heardIndex.slice(0, cue).filter((other) => other === index).length;
    const { start, end } = heard[index];
    const share = (end - start) / sharing;
    return { start: start + position * share, end: start + (position + 1) * share };
  });
}

/**
 * The cue sounding at the given playback time, -1 when none is.
 * @param {Array<{start:number, end:number}|null>} windows
 * @param {number} time seconds
 * @returns {number}
 */
export function activeCueAt(windows, time) {
  return windows.findIndex((window) => window && time >= window.start && time < window.end);
}
