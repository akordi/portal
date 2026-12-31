import { isReloadingForNewVersion } from '@/hooks/useVersionCheck';
import useAppStore from '@/stores/useAppStore';
import useAuthStore from '@/stores/useAuthStore';
import { lxFlowUtils } from '@akordi/lx-ui';
import useViewStore from '@/stores/useViewStore';
import shouldResetView from '@/router/viewReset';

export default (router, { ssr = false } = {}) => {
  // Return-based guard: since lx-ui 2.3 the flow utils no longer take or call
  // a `next` callback — the guard's return value resolves the navigation
  // (true to continue, a route location to redirect).
  router.beforeEach(async (to, from) => {
    // Before the first await: after it the stores of another request could be
    // the active ones on the server.
    const appStore = useAppStore();
    const authStore = useAuthStore();

    if (await isReloadingForNewVersion(to, from)) return false;

    appStore.showError = false;
    appStore.error = '';

    // Public pages do not wait for who is signed in: they follow the store,
    // which main.js fills (from the server's answer, or by asking Kratos).
    if (to.matched.some((record) => record.meta.anonymous)) {
      return true;
    }
    // Server-rendered pages are public, so only the browser gets here.
    if (authStore.session.st === null && !ssr) {
      await authStore.fetchSession().catch(() => {
        // proceed as signed out
      });
    }
    if (authStore.isAuthorized) {
      return true;
    }
    return {
      query: to.path === '/' ? {} : { returnPath: to.fullPath },
      replace: true,
      name: 'notAuthorized',
    };
    // Not using lxFlowUtils.beforeEach — there is no scope system here. It
    // would need `from` back in the signature:
    //   return lxFlowUtils.beforeEach(to, from, appStore, authStore);
  });

  router.afterEach(async (to, from, failure) => {
    if (shouldResetView(to, from, failure)) {
      useViewStore().$reset();
    }
    const appStore = useAppStore();
    await lxFlowUtils.afterEach(to, from, appStore);
  });
};
