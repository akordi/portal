import { withTitleSuffix } from '@/utils/songPage';

/** How many of the artist's most-visited songs lead the page. */
export const POPULAR_COUNT = 5;

export function artistDocumentTitle(artist, t) {
  return withTitleSuffix(
    t('pages.artistView.pageTitle', { artist: artist.title }),
    t('pages.songView.titleSuffix')
  );
}

/**
 * The songs to name first: the most visited this week, or none when no song
 * has enough visits for the order to mean anything.
 */
export function popularSongs(songs, minWeeklyVisits = 1) {
  return [...songs]
    .filter((song) => song.weeklyVisits >= minWeeklyVisits)
    .sort((a, b) => b.weeklyVisits - a.weeklyVisits)
    .slice(0, POPULAR_COUNT);
}

/** One sentence built only from catalogue facts: song count and best-known titles. */
export function artistIntro(artist, songs, popular, t) {
  const count = songs.length;
  if (!popular.length) {
    return t('pages.artistView.intro', { artist: artist.title, count });
  }
  return t('pages.artistView.introPopular', {
    artist: artist.title,
    count,
    songTitles: popular.map((song) => song.title).join(', '),
  });
}

export function artistMetaDescription(songs, popular, t) {
  const titles = [...popular, ...songs.filter((song) => !popular.includes(song))]
    .slice(0, 10)
    .map((song) => song.title)
    .join(', ');
  return t('pages.artistView.metaDescription', { songTitles: titles });
}

/** schema.org MusicGroup with the artist's songs as an ItemList, popular first. */
export function artistJsonLd(artist, songs, popular, origin) {
  const ordered = [...popular, ...songs.filter((song) => !popular.includes(song))];
  const node = {
    '@context': 'https://schema.org',
    '@type': 'MusicGroup',
    name: artist.title,
    url: `${origin}${artist.url}`,
  };
  if (artist.imageUrl) {
    node.image = {
      '@type': 'ImageObject',
      contentUrl: artist.imageUrl,
      creditText: artist.imageAuthor,
      license: artist.imageLicenseUrl || artist.imageSourceUrl,
      acquireLicensePage: artist.imageSourceUrl,
    };
  }
  return {
    ...node,
    track: {
      '@type': 'ItemList',
      numberOfItems: songs.length,
      itemListElement: ordered.slice(0, 50).map((song, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: `${origin}${song.url}`,
        name: song.title,
      })),
    },
  };
}
