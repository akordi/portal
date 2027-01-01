import { useStorage } from '@vueuse/core';
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import authService from '@/services/kratosAuthService';

const initState = {
  active: false,
  family_name: null,
  given_name: null,
  st: null,
  secondsToLive: null,
  secondsToCountdown: null,
  isSessionExtendable: false,
};

export default defineStore('authStore', () => {
  const service = authService();
  // Guarding on `window`, not `sessionStorage` directly — Node 22+ ships a
  // real (in-memory, per-process) global `sessionStorage` by default, so
  // checking it alone no longer reliably detects "is this a real browser".
  const returnPath = useStorage(
    'returnPath',
    null,
    typeof window !== 'undefined' ? sessionStorage : undefined
  );
  const session = ref({ ...initState });

  // `st` is null until the session is first requested, then 'authorized' or 'none'.
  const isAuthorized = computed(() => session.value.st === 'authorized');
  const fullName = computed(() => `${session.value.given_name} ${session.value.family_name}`);
  const showSessionEndCountdown = computed(
    () =>
      isAuthorized.value &&
      !session.value.isSessionExtendable &&
      session.value.secondsToLive &&
      session.value.secondsToLive < 60 * 5
  );

  function fillSession(resp) {
    const { traits } = resp.identity;
    Object.assign(session.value, {
      active: resp.active,
      family_name: traits.family_name,
      given_name: traits.given_name,
      email: traits.email,
      st: 'authorized',
      secondsToLive: Math.floor((new Date(resp.expires_at) - new Date()) / 1000),
      secondsToCountdown: 300,
      isSessionExtendable: true,
    });
  }

  async function clearReturnPath() {
    returnPath.value = null;
  }
  async function getReturnPath() {
    return returnPath.value;
  }
  function $reset() {
    session.value = { ...initState, st: 'none' }; // don't call fetchSession() after reset
  }
  async function login(retPath = null) {
    if (retPath) {
      returnPath.value = retPath;
    }
    return service.authorize();
  }
  /** Takes what the server learned from Kratos: the whoami answer, or null for signed out. */
  function setSession(whoami) {
    if (whoami) {
      fillSession(whoami);
    } else {
      $reset();
    }
  }
  async function loadSession() {
    try {
      const resp = await service.session();
      if (resp.status === 200) {
        fillSession(resp.data);
      }
    } catch (err) {
      $reset();
      throw err;
    }
    return session.value;
  }
  // Callers that ask while a request is on its way share its answer.
  let loading = null;
  function fetchSession() {
    loading ??= loadSession().finally(() => {
      loading = null;
    });
    return loading;
  }
  async function extendSession() {
    try {
      const resp = await service.extendSession();
      if (resp.status === 200) {
        await fetchSession();
      }
    } catch (err) {
      $reset();
      throw err;
    }
  }
  async function logout(redirectPath) {
    const resp = await service.logout(redirectPath);
    if (resp.status !== 200) {
      return;
    }
    const logoutUrl = resp.data.logout_url;
    if (!logoutUrl) {
      return;
    }
    $reset();
    await clearReturnPath();
    window.location.href = logoutUrl;
  }

  return {
    session,
    showSessionEndCountdown,
    fullName,
    isAuthorized,
    fetchSession,
    setSession,
    login,
    extendSession,
    logout,
    $reset,
    clearReturnPath,
    getReturnPath,
  };
});
