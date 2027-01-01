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
// A chord that fits several places equally well gets no time. With more than
// this share of the sheet in doubt, where the sheet starts is itself unknown.
const MAX_SHEET_UNCERTAIN = 0.1;

function grid(rows, columns, value) {
  return Array.from({ length: rows }, () => new Array(columns).fill(value));
}

// For every sheet chord, the recording chord it is matched to in the in-order
// matching with the best score: `heardIndex` (-1 for none). A run of the same
// chord in the sheet may share one recording chord, since a recogniser hears
// a repeated chord as one long one.
//
// Several matchings can score the same: a recording that plays a section
// once more than the sheet writes it does not say which time is left out.
// `heardIndex` is then the earliest place, and `certain` is false.
function matchChords(written, heard) {
  const n = written.length;
  const m = heard.length;
  const gapCost = (i) => (i === n || written[i].startsLine ? BETWEEN_LINES_COST : SKIP_COST);
  const repeats = (i) => i > 1 && written[i - 2].harmony === written[i - 1].harmony;
  // best[i][j]: the first i written chords against the first j heard ones;
  // matched[i][j]: the same, with written chord i matched to heard chord j.
  const best = grid(n + 1, m + 1, 0);
  const matched = grid(n + 1, m + 1, -Infinity);
  for (let j = 1; j <= m; j += 1) {
    best[0][j] = best[0][j - 1] - gapCost(0);
  }
  for (let i = 1; i <= n; i += 1) {
    best[i][0] = best[i - 1][0] - SKIP_COST;
    for (let j = 1; j <= m; j += 1) {
      if (written[i - 1].harmony !== null && written[i - 1].harmony === heard[j - 1].harmony) {
        const joined = repeats(i) ? matched[i - 1][j] : -Infinity;
        matched[i][j] = MATCH_SCORE + Math.max(joined, best[i - 1][j - 1]);
      }
      best[i][j] = Math.max(matched[i][j], best[i - 1][j] - SKIP_COST, best[i][j - 1] - gapCost(i));
    }
  }

  // Back from the end through every best matching at once: inBest and
  // inMatched mark the cells that some best matching passes through. The
  // recording is walked from its end, so a chord's last place is its earliest.
  const inBest = grid(n + 1, m + 1, false);
  const inMatched = grid(n + 1, m + 1, false);
  const heardIndex = new Array(n).fill(-1);
  const places = new Array(n).fill(0);
  const skipped = new Array(n).fill(false);
  const put = (cue, index) => {
    places[cue] += 1;
    heardIndex[cue] = index;
  };
  inBest[n][m] = true;
  for (let i = n; i > 0; i -= 1) {
    for (let j = m; j >= 0; j -= 1) {
      if (inBest[i][j]) {
        if (best[i][j] === matched[i][j]) {
          inMatched[i][j] = true;
        }
        if (best[i][j] === best[i - 1][j] - SKIP_COST) {
          inBest[i - 1][j] = true;
          skipped[i - 1] = true;
        }
        if (j > 0 && best[i][j] === best[i][j - 1] - gapCost(i)) {
          inBest[i][j - 1] = true;
        }
      }
      if (inMatched[i][j]) {
        put(i - 1, j - 1);
        if (matched[i][j] === MATCH_SCORE + best[i - 1][j - 1]) {
          inBest[i - 1][j - 1] = true;
        }
        if (repeats(i) && matched[i][j] === MATCH_SCORE + matched[i - 1][j]) {
          inMatched[i - 1][j] = true;
        }
      }
    }
  }
  // A chord that some best matching leaves out counts as not in the recording.
  return {
    heardIndex: heardIndex.map((index, cue) => (skipped[cue] ? -1 : index)),
    certain: places.map((count) => count <= 1),
  };
}

/**
 * When each chord of the sheet sounds: a `{ start, end }` window in seconds
 * per cue of `rows`, null for a chord that is not in the recording or that
 * fits several places in it equally well. Sheet chords sharing one recording
 * chord split its time evenly. Returns null when the sheet and the timeline
 * do not match well enough to follow along.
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

  const { heardIndex, certain } = matchChords(written, heard);
  const matchedCues = heardIndex.filter((index) => index !== -1);
  if (
    matchedCues.length < MIN_SHEET_MATCHED * chordCount ||
    new Set(matchedCues).size < MIN_RECORDING_MATCHED * heard.length ||
    certain.filter((sure) => !sure).length > MAX_SHEET_UNCERTAIN * chordCount
  ) {
    return null;
  }

  return heardIndex.map((index, cue) => {
    if (index === -1 || !certain[cue]) {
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
