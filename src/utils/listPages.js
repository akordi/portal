import { withTitleSuffix } from '@/utils/songPage';

/** What /akordi/artists shows; hardly any artist starts with a digit. */
export const DEFAULT_LETTER = 'a';

export function letterFromRoute(route) {
  return (route.params.letter || DEFAULT_LETTER).toLowerCase();
}

/** Each letter has one address; the default one is the catalogue itself. */
export function letterLink(letter) {
  return letter === DEFAULT_LETTER
    ? { name: 'akordiArtistList' }
    : { name: 'akordiArtistLetter', params: { letter } };
}

export function artistListTitle(letter, isCatalogue, t) {
  return withTitleSuffix(
    isCatalogue
      ? t('pages.akordiArtistLetter.pageTitle')
      : t('pages.akordiArtistLetter.letterPageTitle', { letter: letter.toUpperCase() }),
    t('pages.songView.titleSuffix')
  );
}

export function artistListDescription(artists, t) {
  const names = artists
    .filter((artist) => artist.songCount > 0)
    .slice(0, 8)
    .map((artist) => artist.title)
    .join(', ');
  return t('pages.akordiArtistLetter.metaDescription', { names });
}

export function topSongsTitle(t) {
  return withTitleSuffix(t('pages.songListTop.pageTitle'), t('pages.songView.titleSuffix'));
}

export function topSongsDescription(songs, t) {
  const songTitles = songs
    .slice(0, 6)
    .map((song) => song.title)
    .join(', ');
  return t('pages.songListTop.metaDescription', { songTitles });
}
