import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

import useArtistStore from '@/stores/useArtistStore';
import useSongStore from '@/stores/useSongStore';
import useTagStore from '@/stores/useTagStore';

vi.hoisted(() => vi.resetModules());

const api = vi.hoisted(() => ({
  getSong: vi.fn(),
  getArtist: vi.fn(),
  getTag: vi.fn(),
  getSongs: vi.fn(),
}));
vi.mock('@/services/akordiService', () => ({
  default: { parseUrl: (url) => Number.parseInt(url, 10), ...api },
}));

const songsPage = (id) => ({
  data: { content: [{ id, title: `Song ${id}`, url: `/song/${id}` }], totalElements: 300 },
});

function deferById(mock) {
  const resolvers = {};
  mock.mockImplementation(
    (id) =>
      new Promise((resolve) => {
        resolvers[id] = () => resolve({ data: { id } });
      })
  );
  return resolvers;
}

beforeEach(() => {
  vi.clearAllMocks();
  setActivePinia(createPinia());
  api.getSongs.mockImplementation(async (params) =>
    songsPage(params['artist.id'] ?? params['tag.id'])
  );
});

function deferNextSongsPage(id) {
  let respond;
  api.getSongs.mockReturnValueOnce(
    new Promise((resolve) => {
      respond = () => resolve(songsPage(id));
    })
  );
  return () => respond();
}

describe.each([
  ['song', useSongStore, api.getSong, 'songFor'],
  ['artist', useArtistStore, api.getArtist, 'artistFor'],
  ['tag', useTagStore, api.getTag, 'tagFor'],
])('%s store', (_, useStore, request, getter) => {
  it('rejects the first response after navigating A to B to A', async () => {
    let finish;
    request
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          })
      )
      .mockResolvedValueOnce({ data: { id: 2 } })
      .mockResolvedValueOnce({ data: { id: 1, title: 'new' } });
    const store = useStore();
    const first = store.load('1-a');
    await store.load('2-b');
    await store.load('1-a');
    finish({ data: { id: 1, title: 'old' } });
    await first;
    expect(store[getter]('1-a').title).toBe('new');
  });

  it('keeps the latest requested item when an earlier response arrives last', async () => {
    const respond = deferById(request);
    const store = useStore();

    const first = store.load('1-a');
    const second = store.load('2-b');
    respond[2]();
    await second;
    respond[1]();

    expect((await first).id).toBe(1);
    expect(store[getter]('2-b')?.id).toBe(2);
    if (store.songs) expect(store.songs.map((song) => song.id)).toEqual([2]);
  });
});

describe('late follow-up responses', () => {
  it('drops related songs of a song that is no longer shown', async () => {
    api.getSong.mockImplementation(async (id) => ({ data: { id } }));
    const store = useSongStore();
    await store.load('1-a');
    const respond = deferNextSongsPage(9);
    const related = store.loadRelated(7, 1);
    await store.load('2-b');
    respond();
    await related;

    expect(store.relatedSongs).toEqual([]);
  });

  it('drops related songs of the previous song when the next one fails to load', async () => {
    const store = useSongStore();
    api.getSong.mockResolvedValueOnce({ data: { id: 1 } });
    await store.load('1');
    await store.loadRelated(7, 1);
    expect(store.relatedSongs).toHaveLength(1);

    api.getSong.mockRejectedValueOnce(new Error('Network Error'));
    await expect(store.load('2')).rejects.toThrow('Network Error');

    expect(store.relatedSongs).toEqual([]);
  });

  it('does not append the next page of a previous tag', async () => {
    api.getTag.mockImplementation(async (id) => ({ data: { id } }));
    const store = useTagStore();
    await store.load('1-a');
    const respond = deferNextSongsPage(1);
    const more = store.loadMore();
    await store.load('2-b');
    respond();
    await more;

    expect(store.songs.map((song) => song.id)).toEqual([2]);
    expect(store.page).toBe(0);
  });
});
