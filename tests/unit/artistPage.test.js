import { describe, expect, it } from 'vitest';
import {
  artistDocumentTitle,
  artistIntro,
  artistJsonLd,
  artistMetaDescription,
  popularSongs,
} from '@/utils/artistPage';

const t = (key, params) => `${key}:${JSON.stringify(params ?? {})}`;
const artist = { id: 4, title: 'Raimonds Pauls', url: '/band/4-Raimonds_Pauls' };
const songs = [
  { id: 1, title: 'Atvadu valsis', url: '/song/1-a', weeklyVisits: 3 },
  { id: 2, title: 'Circenīša Ziemassvētki', url: '/song/2-c', weeklyVisits: 527 },
  { id: 3, title: 'Dāvāja Māriņa', url: '/song/3-d', weeklyVisits: 40 },
  { id: 4, title: 'Zvani un sveces', url: '/song/4-z', weeklyVisits: 204 },
];

describe('artist page', () => {
  it('orders popular songs by weekly visits and drops the barely visited', () => {
    expect(popularSongs(songs, 5).map((s) => s.id)).toEqual([2, 4, 3]);
    expect(popularSongs(songs, 1000)).toEqual([]);
  });

  it('builds the intro from the song count and popular titles only', () => {
    const popular = popularSongs(songs, 5);
    expect(artistIntro(artist, songs, popular, t)).toBe(
      'pages.artistView.introPopular:{"artist":"Raimonds Pauls","count":4,' +
        '"songTitles":"Circenīša Ziemassvētki, Zvani un sveces, Dāvāja Māriņa"}'
    );
    expect(artistIntro(artist, songs, [], t)).toBe(
      'pages.artistView.intro:{"artist":"Raimonds Pauls","count":4}'
    );
  });

  it('names popular songs first in the meta description', () => {
    const popular = popularSongs(songs, 5);
    expect(artistMetaDescription(songs, popular, t)).toBe(
      'pages.artistView.metaDescription:{"songTitles":' +
        '"Circenīša Ziemassvētki, Zvani un sveces, Dāvāja Māriņa, Atvadu valsis"}'
    );
  });

  it('adds the suffix to the document title when it fits', () => {
    const tr = (key, params) =>
      key === 'pages.artistView.pageTitle' ? `${params.artist} dziesmas` : 'akordi un vārdi';
    expect(artistDocumentTitle(artist, tr)).toBe('Raimonds Pauls dziesmas – akordi un vārdi');
  });

  it('describes the artist as a MusicGroup with every song listed once', () => {
    const ld = artistJsonLd(artist, songs, popularSongs(songs, 5), 'https://www.akordi.lv');
    expect(ld['@type']).toBe('MusicGroup');
    expect(ld.url).toBe('https://www.akordi.lv/band/4-Raimonds_Pauls');
    expect(ld.track.numberOfItems).toBe(4);
    expect(ld.track.itemListElement.map((item) => item.name)).toEqual([
      'Circenīša Ziemassvētki',
      'Zvani un sveces',
      'Dāvāja Māriņa',
      'Atvadu valsis',
    ]);
  });
});

describe('artist photo in structured data', () => {
  it('adds the Commons photo with its credit and licence', () => {
    const withPhoto = {
      ...artist,
      imageUrl: 'https://upload.wikimedia.org/a.jpg',
      imageAuthor: 'X',
      imageLicense: 'CC BY-SA 2.0',
      imageLicenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0',
      imageSourceUrl: 'https://commons.wikimedia.org/wiki/File:A.jpg',
    };
    const ld = artistJsonLd(withPhoto, songs, [], 'https://www.akordi.lv');
    expect(ld.image).toEqual({
      '@type': 'ImageObject',
      contentUrl: 'https://upload.wikimedia.org/a.jpg',
      creditText: 'X',
      license: 'https://creativecommons.org/licenses/by-sa/2.0',
      acquireLicensePage: 'https://commons.wikimedia.org/wiki/File:A.jpg',
    });
    expect(artistJsonLd(artist, songs, [], '').image).toBeUndefined();
  });
});
