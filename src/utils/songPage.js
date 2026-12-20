/**
 * Longest <title> that Google shows whole on a results page; a longer one is
 * cut off, so the suffix is only added when the full title still fits.
 */
export const MAX_TITLE_LENGTH = 60;

/** Appends the translated suffix (e.g. "akordi un vārdi") when it fits. */
export function withTitleSuffix(base, suffix) {
  const full = `${base} – ${suffix}`;
  return full.length <= MAX_TITLE_LENGTH ? full : base;
}

/** "Artist - Title – akordi un vārdi", or "– vārdi" for a song without chords. */
export function songDocumentTitle(song, hasChords, t) {
  const base = `${song.mainArtist.title} - ${song.title}`;
  const key = hasChords ? 'pages.songView.titleSuffix' : 'pages.songView.titleSuffixLyrics';
  return withTitleSuffix(base, t(key));
}
