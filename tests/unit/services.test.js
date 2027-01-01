import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => vi.resetModules());

const { create, originalConfig } = vi.hoisted(() => {
  const original = window.config;
  window.config = { authUrl: 'https://id.test', publicUrl: 'https://portal.test/' };
  return { create: vi.fn(), originalConfig: original };
});
vi.mock('axios', () => ({ default: { create } }));

import akordiService from '@/services/akordiService';
import chordgenSongService from '@/services/chordgenSongService';
import http, { setSsrApiBaseUrl } from '@/services/http';
import httpAnon from '@/services/httpAnon';
import kratosAuthService from '@/services/kratosAuthService';
import preferenceService from '@/services/preferenceService';
import songbookService from '@/services/songbookService';

const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };

let calls;

beforeEach(() => {
  calls = [];
  create.mockReset();
  create.mockImplementation((config) => {
    const record =
      (method) =>
      (...args) => {
        calls.push({
          method,
          baseURL: config.baseURL,
          credentials: config.withCredentials === true,
          args,
        });
        return Promise.resolve({ data: method });
      };
    return {
      get: record('get'),
      post: record('post'),
      put: record('put'),
      patch: record('patch'),
      delete: record('delete'),
    };
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  setSsrApiBaseUrl('');
});

afterAll(() => {
  window.config = originalConfig;
  vi.resetModules();
});

function sent(method, baseURL, credentials, ...args) {
  return [{ method, baseURL, credentials, args }];
}

describe('http clients', () => {
  it('sends cookies and JSON headers to the given base URL', () => {
    http('/api/v2');

    expect(create).toHaveBeenCalledWith({ baseURL: '/api/v2', withCredentials: true, headers });
  });

  it('creates the anonymous client without cookies', () => {
    httpAnon('/api/v2');

    expect(create).toHaveBeenCalledWith({ baseURL: '/api/v2', headers });
    expect(create.mock.calls[0][0].withCredentials).toBeUndefined();
  });

  it('keeps an empty base URL in the browser even when a server URL is set', () => {
    setSsrApiBaseUrl('http://api.internal:8080');

    http('');
    httpAnon('');

    expect(create.mock.calls.map(([config]) => config.baseURL)).toEqual(['', '']);
  });

  describe('on the server', () => {
    beforeEach(() => {
      vi.stubGlobal('window', undefined);
    });

    it('falls back to an empty base URL until one is set', () => {
      http('');
      httpAnon();

      expect(create.mock.calls.map(([config]) => config.baseURL)).toEqual(['', '']);
    });

    it('uses the server URL for both clients when none is passed', () => {
      setSsrApiBaseUrl('http://api.internal:8080');

      http('');
      httpAnon('');
      http();

      expect(create.mock.calls.map(([config]) => config.baseURL)).toEqual([
        'http://api.internal:8080',
        'http://api.internal:8080',
        'http://api.internal:8080',
      ]);
    });

    it('prefers an explicit base URL', () => {
      setSsrApiBaseUrl('http://api.internal:8080');

      http('/api/v2');
      httpAnon('https://id.test');

      expect(create.mock.calls.map(([config]) => config.baseURL)).toEqual([
        '/api/v2',
        'https://id.test',
      ]);
    });

    it('clears the server URL when it is set to nothing', () => {
      setSsrApiBaseUrl('http://api.internal:8080');
      setSsrApiBaseUrl(undefined);

      http('');
      httpAnon('');

      expect(create.mock.calls.map(([config]) => config.baseURL)).toEqual(['', '']);
    });
  });
});

describe('akordiService', () => {
  it.each([
    ['123', 123],
    ['123-some-title', 123],
    ['song-45-live', 45],
    ['007', 7],
    [12, 12],
    ['no-digits', null],
    ['', null],
    [undefined, null],
    [null, null],
  ])('parses the id out of %j as %j', (url, id) => {
    expect(akordiService.parseUrl(url)).toBe(id);
  });

  it.each([
    ['getArtist', [7], '/api/v2/artists/7'],
    ['getArtistLetters', [], '/api/v2/artists/letters'],
    ['getTag', [3], '/api/v2/tags/3'],
    ['getFeaturedTags', [], '/api/v2/tags/featured'],
    ['getSong', [9], '/api/v2/songs/9'],
  ])('%s reads %s%s without cookies', async (name, args, url) => {
    await akordiService[name](...args);

    expect(calls).toEqual(sent('get', '', false, url));
  });

  it.each([
    ['getArtists', '/api/v2/artists'],
    ['getTags', '/api/v2/tags'],
    ['getSongs', '/api/v2/songs'],
  ])('%s passes the list parameters through', async (name, url) => {
    const params = { size: 50, page: 2, sort: 'title,asc', letter: 'A' };

    await akordiService[name](params);

    expect(calls).toEqual(sent('get', '', false, url, { params }));
  });

  it('saves a song edit', async () => {
    const edit = { songId: 4, body: 'text' };

    await akordiService.saveEdit(edit);

    expect(calls).toEqual(sent('post', '', false, '/api/v2/edits', edit));
  });

  it('searches artists by the start of the title', async () => {
    await akordiService.searchArtist('pr');

    expect(calls).toEqual(
      sent('get', '', false, '/api/v2/artists', { params: { titleStartsWith: 'pr' } })
    );
  });

  it('runs a quick search with the caller’s abort signal', async () => {
    const { signal } = new AbortController();

    await akordiService.quickSearch('saule', { size: 6, skip: 0 }, signal);

    expect(calls).toEqual(
      sent('get', '', false, '/api/v2/search', { params: { size: 6, skip: 0, q: 'saule' }, signal })
    );
  });

  it('aborts the previous full search when a new one starts', async () => {
    await akordiService.search('first', { size: 20 });
    const firstSignal = calls[0].args[1].signal;
    expect(firstSignal.aborted).toBe(false);

    await akordiService.search('second', { size: 20, q: 'ignored' });

    expect(firstSignal.aborted).toBe(true);
    expect(calls[1].args).toEqual([
      '/api/v2/search',
      { params: { size: 20, q: 'second' }, signal: expect.any(AbortSignal) },
    ]);
    expect(calls[1].args[1].signal.aborted).toBe(false);
  });
});

describe('songbookService', () => {
  it.each([
    ['findAll', [], 'get', ['/me/songbooks']],
    ['findOne', [5], 'get', ['/me/songbooks/5']],
    ['findPublic', ['abc'], 'get', ['/songbooks/abc']],
    ['save', [{ name: 'New' }], 'post', ['/me/songbooks', { name: 'New' }]],
    ['save', [{ id: 5, name: 'Old' }], 'patch', ['/me/songbooks/5', { id: 5, name: 'Old' }]],
    ['delete', [5], 'delete', ['/me/songbooks/5']],
    ['getSongs', [5], 'get', ['/me/songbooks/5/songs']],
    ['getPublicSongs', ['abc'], 'get', ['/songbooks/abc/songs']],
    ['addSong', [5, 9], 'put', ['/me/songbooks/5/songs/9']],
    ['removeSong', [5, 9], 'delete', ['/me/songbooks/5/songs/9']],
    ['reorderSongs', [5, [9, 8]], 'put', ['/me/songbooks/5/order', { songIds: [9, 8] }]],
    ['getSongSongbooks', [9], 'get', ['/me/songs/9/songbooks']],
  ])('%s(%j) sends %s %j with cookies', async (name, args, method, request) => {
    await songbookService[name](...args);

    expect(calls).toEqual(sent(method, '/api/v2', true, ...request));
  });
});

describe('chordgenSongService', () => {
  it.each([
    ['findAll', [{ page: 1 }], 'get', false, ['/chordgen-songs', { params: { page: 1 } }]],
    ['findOne', [3], 'get', false, ['/chordgen-songs/3']],
    ['getQueue', [], 'get', false, ['/chordgen-songs/queue']],
    ['submit', [{ url: 'u' }], 'post', true, ['/me/chordgen-songs', { url: 'u' }]],
    ['getMyJob', ['j1'], 'get', true, ['/me/chordgen-songs/jobs/j1']],
    ['getMyLimit', [], 'get', true, ['/me/chordgen-songs/limit']],
    ['getMyRating', [3], 'get', true, ['/me/chordgen-songs/3/rating']],
    ['submitRating', [3, 4], 'put', true, ['/me/chordgen-songs/3/rating', { rating: 4 }]],
  ])('%s(%j) sends %s, cookies: %s', async (name, args, method, credentials, request) => {
    await chordgenSongService[name](...args);

    expect(calls).toEqual(sent(method, '/api/v2', credentials, ...request));
  });
});

describe('preferenceService', () => {
  it.each([
    ['getPreferences', [], 'get', ['/me/preferences']],
    [
      'savePreferences',
      [{ instrument: 'guitar' }],
      'patch',
      ['/me/preferences', { instrument: 'guitar' }],
    ],
    ['getSongPreferences', [9], 'get', ['/me/songs/9/preferences']],
    [
      'saveSongPreferences',
      [9, { transpose: 2 }],
      'patch',
      ['/me/songs/9/preferences', { transpose: 2 }],
    ],
  ])('%s(%j) sends %s %j with cookies', async (name, args, method, request) => {
    await preferenceService[name](...args);

    expect(calls).toEqual(sent(method, '/api/v2', true, ...request));
  });
});

describe('kratosAuthService', () => {
  it('reads the session from the identity service', async () => {
    await kratosAuthService().session();

    expect(calls).toEqual(sent('get', 'https://id.test', true, '/sessions/whoami'));
  });

  it('extends the session through the API', async () => {
    await kratosAuthService().extendSession();

    expect(calls).toEqual(sent('post', '/api/v2/', true, '/session/extend'));
  });

  it.each([
    ['songbooks', 'https://portal.test/songbooks'],
    [undefined, 'https://portal.test/'],
  ])('asks for a logout that returns to %s', async (path, returnTo) => {
    await kratosAuthService().logout(path);

    expect(calls).toEqual(
      sent('get', 'https://id.test', true, `self-service/logout/browser?return_to=${returnTo}`)
    );
  });
});
