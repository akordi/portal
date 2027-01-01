import { createPinia, setActivePinia } from 'pinia';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { request, http, originalConfig } = vi.hoisted(() => {
  const original = window.config;
  window.config = { authUrl: 'https://id.test', publicUrl: 'https://portal.test/' };
  return {
    request: { get: vi.fn(), post: vi.fn() },
    http: vi.fn(),
    originalConfig: original,
  };
});
vi.mock('@/services/http', () => ({ default: http }));

import useAuthStore from '@/stores/useAuthStore';

const whoami = {
  id: 'session-1',
  active: true,
  expires_at: '2026-01-01T01:00:00Z',
  identity: {
    id: 'user-1',
    traits: { given_name: 'Anna', family_name: 'Singer', email: 'anna@example.com' },
  },
};
const unauthorized = { response: { status: 401 } };

let store;

async function signIn() {
  request.get.mockResolvedValueOnce({ status: 200, data: whoami });
  await store.fetchSession();
}

beforeEach(() => {
  vi.resetAllMocks();
  http.mockReturnValue(request);
  vi.useFakeTimers({ now: new Date('2026-01-01T00:00:00Z') });
  sessionStorage.setItem('returnPath', '/songbooks');
  setActivePinia(createPinia());
  store = useAuthStore();
});

afterEach(() => {
  vi.useRealTimers();
  sessionStorage.clear();
  window.location.hash = '';
});

afterAll(() => {
  window.config = originalConfig;
});

describe('fetchSession', () => {
  it('is signed out with an unknown state until the session is fetched', () => {
    expect(store.session.st).toBeNull();
    expect(store.isAuthorized).toBe(false);
  });

  it('signs in and fills the session from the identity', async () => {
    await signIn();

    expect(http).toHaveBeenCalledWith('https://id.test/');
    expect(request.get).toHaveBeenCalledWith('sessions/whoami');
    expect(store.isAuthorized).toBe(true);
    expect(store.fullName).toBe('Anna Singer');
    expect(store.showSessionEndCountdown).toBe(false);
    expect(store.session).toMatchObject({
      active: true,
      given_name: 'Anna',
      family_name: 'Singer',
      email: 'anna@example.com',
      st: 'authorized',
      secondsToLive: 3600,
      secondsToCountdown: 300,
    });
  });

  it('drops an earlier session and rethrows when the session is rejected', async () => {
    await signIn();
    request.get.mockRejectedValueOnce(unauthorized);

    await expect(store.fetchSession()).rejects.toBe(unauthorized);

    expect(store.isAuthorized).toBe(false);
    expect(store.session).toMatchObject({ active: false, st: 'none', given_name: null });
    expect(store.session.email).toBeUndefined();
  });

  it('stays signed out on a response other than 200', async () => {
    request.get.mockResolvedValue({ status: 204 });

    await store.fetchSession();

    expect(store.isAuthorized).toBe(false);
  });
});

describe('fetchSession asked twice at once', () => {
  it('sends one request and gives both callers the same answer', async () => {
    request.get.mockResolvedValue({ status: 200, data: whoami });

    const [first, second] = await Promise.all([store.fetchSession(), store.fetchSession()]);

    expect(first).toBe(second);
    expect(request.get).toHaveBeenCalledTimes(1);
  });
});

describe('fetchSession after a failed request', () => {
  it('asks again', async () => {
    request.get
      .mockRejectedValueOnce(unauthorized)
      .mockResolvedValue({ status: 200, data: whoami });

    await expect(store.fetchSession()).rejects.toBe(unauthorized);
    await store.fetchSession();

    expect(store.isAuthorized).toBe(true);
  });
});

describe('setSession', () => {
  it('signs in from the answer the server got from Kratos, without a request', () => {
    store.setSession(whoami);

    expect(store.isAuthorized).toBe(true);
    expect(store.session).toMatchObject({ st: 'authorized', given_name: 'Anna' });
    expect(request.get).not.toHaveBeenCalled();
  });

  it('is signed out, and no longer unknown, when the server found no session', () => {
    store.setSession(null);

    expect(store.isAuthorized).toBe(false);
    expect(store.session.st).toBe('none');
  });
});

describe('extendSession', () => {
  it('extends the session through the API and reloads it', async () => {
    request.post.mockResolvedValue({ status: 200 });
    request.get.mockResolvedValue({ status: 200, data: whoami });

    await store.extendSession();

    expect(http).toHaveBeenCalledWith('/api/v2/');
    expect(request.post).toHaveBeenCalledWith('/session/extend');
    expect(store.session.secondsToLive).toBe(3600);
  });

  it('drops the session and rethrows when extending fails', async () => {
    await signIn();
    request.post.mockRejectedValue(unauthorized);

    await expect(store.extendSession()).rejects.toBe(unauthorized);

    expect(store.isAuthorized).toBe(false);
  });
});

describe('logout', () => {
  beforeEach(signIn);

  it('forgets the session and return path and opens the logout page', async () => {
    request.get.mockResolvedValueOnce({ status: 200, data: { logout_url: '#logged-out' } });
    expect(await store.getReturnPath()).toBe('/songbooks');

    await store.logout('sessionEnded');

    expect(request.get).toHaveBeenLastCalledWith(
      `self-service/logout/browser?return_to=${encodeURIComponent('https://portal.test/sessionEnded')}`
    );
    expect(store.isAuthorized).toBe(false);
    expect(await store.getReturnPath()).toBeNull();
    expect(window.location.hash).toBe('#logged-out');
  });

  it.each([
    ['has no logout page', { status: 200, data: {} }],
    ['is not a 200', { status: 204 }],
  ])('keeps the session when the response %s', async (_, response) => {
    request.get.mockResolvedValueOnce(response);

    await store.logout();

    expect(store.isAuthorized).toBe(true);
    expect(await store.getReturnPath()).toBe('/songbooks');
    expect(window.location.hash).toBe('');
  });

  it('keeps the session when the logout request fails', async () => {
    request.get.mockRejectedValueOnce(unauthorized);

    await expect(store.logout()).rejects.toBe(unauthorized);

    expect(store.isAuthorized).toBe(true);
    expect(await store.getReturnPath()).toBe('/songbooks');
  });
});
