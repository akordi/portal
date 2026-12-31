import { flushPromises } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

const { authStore, appStore, versionCheck } = vi.hoisted(() => ({
  authStore: { session: {}, isAuthorized: false, fetchSession: vi.fn() },
  appStore: {},
  versionCheck: vi.fn(),
}));
vi.mock('@/stores/useAuthStore', () => ({ default: () => authStore }));
vi.mock('@/stores/useAppStore', () => ({ default: () => appStore }));
vi.mock('@/stores/useViewStore', () => ({ default: () => ({ $reset: vi.fn() }) }));
vi.mock('@/hooks/useVersionCheck', () => ({ isReloadingForNewVersion: versionCheck }));
vi.mock('@akordi/lx-ui', () => ({
  lxFlowUtils: { afterEach: vi.fn() },
  LxBadge: {},
  LxList: {},
  LxValuePicker: {},
}));

import events from '@/router/events';
import routes from '@/router/routes';

const SIGNED_IN_ROUTES = ['userProfile', 'songbook', 'songbookAddSongs', 'songbookEdit'];

const stub = { template: '<div />' };

let router;

beforeEach(() => {
  vi.resetAllMocks();
  authStore.session = { st: null };
  authStore.isAuthorized = false;
  authStore.fetchSession.mockResolvedValue();
  Object.assign(appStore, { showError: true, error: 'old error' });
  versionCheck.mockResolvedValue(false);
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'start', component: stub },
      { path: '/public', name: 'public', component: stub, meta: { anonymous: true } },
      { path: '/private', name: 'private', component: stub, meta: { anonymous: false } },
      { path: '/unmarked', name: 'unmarked', component: stub },
      { path: '/401', name: 'notAuthorized', component: stub, meta: { anonymous: true } },
    ],
  });
  events(router);
});

describe('router guard', () => {
  it.each(['private', 'unmarked'])(
    'sends a signed-out visitor of a %s route to the sign-in notice',
    async (name) => {
      authStore.fetchSession.mockRejectedValue(new Error('401'));

      await router.push(`/${name}?q=1`);

      expect(router.currentRoute.value.name).toBe('notAuthorized');
      expect(router.currentRoute.value.query).toEqual({ returnPath: `/${name}?q=1` });
    }
  );

  it('keeps no return path for the root', async () => {
    await router.push('/');

    expect(router.currentRoute.value.fullPath).toBe('/401');
  });

  it('opens an anonymous route when the session cannot be fetched', async () => {
    authStore.fetchSession.mockRejectedValue(new Error('401'));

    await router.push('/public');

    expect(router.currentRoute.value.name).toBe('public');
    expect(appStore).toMatchObject({ showError: false, error: '' });
  });

  it('opens a private route once the fetched session signs the visitor in', async () => {
    authStore.fetchSession.mockImplementation(async () => {
      authStore.isAuthorized = true;
    });

    await router.push('/private');

    expect(router.currentRoute.value.name).toBe('private');
  });

  it('opens a public route without waiting for the answer', async () => {
    let answer;
    authStore.fetchSession.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );

    await router.push('/public');

    expect(router.currentRoute.value.name).toBe('public');
    expect(authStore.fetchSession).toHaveBeenCalledOnce();
    answer();
  });

  it('asks once when the visitor moves on before the answer has come', async () => {
    let answer;
    authStore.fetchSession.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );

    await router.push('/public');
    const opening = router.push('/private');
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('public');
    Object.assign(authStore, { isAuthorized: true, session: { st: 'authorized' } });
    answer();
    await opening;

    expect(authStore.fetchSession).toHaveBeenCalledOnce();
    expect(router.currentRoute.value.name).toBe('private');
  });

  it('does not fetch a session whose state is already known', async () => {
    authStore.session.st = 'none';

    await router.push('/private');

    expect(authStore.fetchSession).not.toHaveBeenCalled();
    expect(router.currentRoute.value.name).toBe('notAuthorized');
  });

  it('asks only after the server-rendered page has been hydrated', async () => {
    let mounted;
    const hydrating = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/public', name: 'public', component: stub, meta: { anonymous: true } }],
    });
    events(hydrating, {
      afterMount: new Promise((resolve) => {
        mounted = resolve;
      }),
    });

    await hydrating.push('/public');
    await flushPromises();
    expect(hydrating.currentRoute.value.name).toBe('public');
    expect(authStore.fetchSession).not.toHaveBeenCalled();

    mounted();
    await flushPromises();
    expect(authStore.fetchSession).toHaveBeenCalledOnce();
  });

  it('does not ask for the session while rendering on the server', async () => {
    const onServer = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/public', name: 'public', component: stub, meta: { anonymous: true } }],
    });
    events(onServer, { ssr: true });

    await onServer.push('/public');

    expect(authStore.fetchSession).not.toHaveBeenCalled();
    expect(onServer.currentRoute.value.name).toBe('public');
  });

  it('stops before the session check while reloading for a new version', async () => {
    versionCheck.mockResolvedValue(true);

    await router.push('/public');

    expect(authStore.fetchSession).not.toHaveBeenCalled();
    expect(router.currentRoute.value.name).toBeUndefined();
  });
});

describe('routes', () => {
  it('requires signing in only for the profile and for managing songbooks', () => {
    const [{ meta, children }] = routes;
    const signedIn = children.filter((route) => route.name && !route.meta.anonymous);

    expect(routes).toHaveLength(1);
    expect(meta.anonymous).toBe(false);
    expect(signedIn.map((route) => route.name)).toEqual(SIGNED_IN_ROUTES);
  });
});
