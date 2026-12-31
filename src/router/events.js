import { isReloadingForNewVersion } from '@/hooks/useVersionCheck';
import useAppStore from '@/stores/useAppStore';
import useAuthStore from '@/stores/useAuthStore';
import { lxFlowUtils } from '@akordi/lx-ui';
import useViewStore from '@/stores/useViewStore';
import shouldResetView from '@/router/viewReset';

export default (router, { ssr = false, afterMount } = {}) => {
  let asking = null;
  // Return-based guard: since lx-ui 2.3 the flow utils no longer take or call
  // a `next` callback — the guard's return value resolves the navigation
  // (true to continue, a route location to redirect).
  router.beforeEach(async (to, from) => {
    if (await isReloadingForNewVersion(to, from)) return false;

    const appStore = useAppStore();
    const authStore = useAuthStore();

    appStore.showError = false;
    appStore.error = '';

    // Who is signed in is asked once, on the first page. The server has asked
    // Kratos with the visitor's cookie before the navigation (ssr/session.js)
    // and its answer comes to the browser with the page, so the browser asks
    // only when that is missing. The server itself never asks from here.
    const isPublic = to.matched.some((record) => record.meta.anonymous);
    if (authStore.session.st === null && !asking && !ssr) {
      // A page that is being hydrated is public; a protected one cannot wait
      // for the mount, because the mount waits for this navigation.
      asking = Promise.resolve(isPublic ? afterMount : undefined)
        .then(() => authStore.fetchSession())
        .catch(() => {
          // proceed as signed out
        })
        .finally(() => {
          asking = null;
        });
    }

    // Public pages do not wait for the answer: they follow the store.
    if (isPublic) {
      return true;
    }
    await asking;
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
