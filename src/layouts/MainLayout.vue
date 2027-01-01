<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
// ToDo: develop login & get session
import CookiesConsent from '@/components/CookiesConsent.vue';
import SiteMapFooter from '@/components/SiteMapFooter.vue';
import { invoke, until, useIdle, useIntervalFn } from '@vueuse/core';
import { LxShell } from '@akordi/lx-ui';
import { shellTexts } from '@/utils/texts';
import useErrors from '@/hooks/useErrors';
import useAccountPreferencesStore from '@/stores/useAccountPreferencesStore';
import useAppStore from '@/stores/useAppStore';
import useAuthStore from '@/stores/useAuthStore';
import useConfirmStore from '@/stores/useConfirmStore';
import useNotifyStore from '@/stores/useNotifyStore';
import useViewStore from '@/stores/useViewStore';
import configBool from '@/utils/configBool';
import useAppConfig from '@/hooks/useAppConfig';
import useGlobalSearch from '@/hooks/useGlobalSearch';
import useVersionCheck from '@/hooks/useVersionCheck';

const authStore = useAuthStore();
const accountPreferencesStore = useAccountPreferencesStore();
const notify = useNotifyStore();
const viewStore = useViewStore();
const errors = useErrors();
const router = useRouter();
const confirmStore = useConfirmStore();
const appStore = useAppStore();
// Read via inject (see useAppConfig) rather than window.config so the header
// renders the same on the server and the client: authEnabled arrives as the
// string "true" from index.html and as a boolean from server.mjs's
// readConfig(), and configBool normalizes both.
const appConfig = useAppConfig();
const globalSearch = useGlobalSearch();
useVersionCheck();

const secondsToIdle = 10;
const secondsCheckApiInterval = 30;

const { idle } = useIdle(secondsToIdle * 1000);

const idleModalOpened = ref(false);
// lx-ui 2.2.9 exposes the nav-bar collapsed/expanded state as a controlled
// v-model; without binding it the menu toggle button does nothing.
const navBarSwitch = ref(null);
const translate = useI18n();
const $t = translate.t;
const route = useRoute();
const shellMode = computed(() => {
  const ret = 'public';
  return ret;
});

const hasLoginButton = computed(() => configBool(appConfig.authEnabled));

// LxShell expects an object; it maps the canonical value (staging → "test",
// development → "dev", etc.) to the header badge shown outside production.
const shellEnvironment = computed(() => ({
  environment: appConfig.environment,
}));

const nav = computed(() => {
  const ret = [
    {
      label: $t('pages.dashboard.title'),
      icon: 'dashboard',
      to: { name: 'dashboard' },
    },
    {
      label: $t('pages.songs.title'),
      icon: 'search-details',
      to: { name: 'songSearch' },
    },
    {
      label: $t('pages.akordiArtistLetter.title'),
      icon: 'users',
      to: { name: 'akordiArtistList' },
    },
    {
      label: $t('pages.tagList.title'),
      icon: 'tag',
      to: { name: 'tagList' },
    },
    {
      label: $t('pages.chordsLibrary.title', 'Chords'),
      icon: 'list-bulleted',
      to: { name: 'chordsLibrary' },
    },
    {
      label: $t('pages.songNew.title'),
      icon: 'add-item',
      to: { name: 'songNew' },
    },
    {
      label: $t('pages.chordGenerator.title'),
      icon: 'file-audio',
      to: { name: 'chordGeneratorList' },
    },
  ];

  if (authStore.isAuthorized) {
    ret.push({
      label: $t('pages.songbook.title'),
      icon: 'list-bulleted',
      to: { name: 'songbook' },
      type: 'user-menu',
    });
  }

  ret.push({
    label: $t('pages.userProfile.viewProfile'),
    icon: 'user-profile',
    to: { name: 'userProfile' },
    type: 'user-menu',
  });
  return ret;
});

const coverLogo = ref('/imgs/logo-50.svg');

const bodyObserver =
  typeof MutationObserver !== 'undefined'
    ? new MutationObserver((mutationsList) => {
        const classMutation = mutationsList.find(
          (mutation) => mutation.type === 'attributes' && mutation.attributeName === 'class'
        );

        if (classMutation) {
          const newClass = document.body.className;

          if (newClass.includes('theme-dark')) {
            coverLogo.value = '/imgs/logo-50.svg';
          } else if (newClass.includes('theme-contrast')) {
            coverLogo.value = '/imgs/logo-50.svg';
          } else {
            coverLogo.value = '/imgs/logo-50-dark.svg';
          }
        }
      })
    : null;
onMounted(() => {
  bodyObserver?.observe(document.body, { attributes: true });
});

watch(
  () => authStore.isAuthorized,
  async (isAuthorized) => {
    if (!isAuthorized) {
      accountPreferencesStore.$reset();
      return;
    }
    // The server knows who is signed in but cannot call the API as them.
    if (typeof window === 'undefined') {
      return;
    }
    try {
      await accountPreferencesStore.loadPreferences();
    } catch (err) {
      notify.pushError($t('pages.userProfile.preferences.loadError'));
    }
  },
  { immediate: true }
);

const systemName = computed(() => $t('title.shortName'));
const pageTitle = computed(() => viewStore.title || $t(router.currentRoute.value.meta.title));
const pageDescription = computed(
  () =>
    viewStore.description ||
    (router.currentRoute.value.meta.description
      ? $t(router.currentRoute.value.meta.description)
      : '')
);

const breadcrumbs = computed(() => {
  const ret = [];
  if (route.meta.breadcrumbs) {
    route.meta.breadcrumbs.forEach((item) => {
      // Hide breadcrumbs that link to authenticated-only pages from anonymous users
      // (e.g. a public songbook view should not link back to "My songbooks").
      const target = item.to ? router.resolve(item.to) : null;
      if (target?.meta?.anonymous === false && !authStore.isAuthorized) {
        return;
      }
      const to = item.retainQueryParams ? { ...item.to, query: route.query } : item.to;
      ret.push({
        label: $t(item.text),
        to,
      });
    });
  }
  return ret;
});

const showBackButton = computed(() => breadcrumbs.value.length > 0);

const selectedNavItems = computed(() => {
  const ret = {};
  ret[router.currentRoute.value.name] = true;
  if (route.name === 'akordiArtistLetter') ret.akordiArtistList = true;
  if (route.meta?.breadcrumbs) {
    route.meta?.breadcrumbs.forEach((item) => {
      ret[item.to?.name] = true;
    });
  }
  return ret;
});

function goBack(path) {
  if (path !== -1) {
    router.push(path);
  } else {
    router.back();
  }
}
function openSearchPage(q) {
  router.push({ name: 'songSearch', query: { q } });
}

function goHome() {
  router.push({ name: 'dashboard' });
}

const userInfo = computed(() => {
  if (authStore.isAuthorized) {
    return {
      firstName: authStore.session?.given_name,
      lastName: authStore.session?.family_name,
      institution: null,
    };
  }
  return null;
});

const closeModal = () => {
  idleModalOpened.value = false;
};

const openModal = () => {
  idleModalOpened.value = true;
};

async function logout(redirectPath = '') {
  try {
    const resp = await authStore.logout(redirectPath);
    if (resp.status === 200) {
      closeModal();
      window.location.href = resp.data.logout_url;
    }
  } catch (err) {
    const error = errors.get(err);
    if (error.status === 401) {
      authStore.$reset();
      router.push({ name: 'sessionEnded' });
      return;
    }
    if (error.status !== 401 && error.data) {
      notify.pushError(error.data);
    }
  } finally {
    closeModal();
  }
}

async function primary() {
  await logout();
  confirmStore.$state.isOpen = false;
}
async function secondary() {
  confirmStore.$state.isOpen = false;
}

function openConfirmModal() {
  confirmStore.push(
    $t('confirm.logout.title'),
    $t('confirm.logout.message'),
    $t('confirm.logout.yes'),
    $t('confirm.logout.no'),
    primary,
    secondary
  );
}

function confirmModalClosed() {
  confirmStore.$state.isOpen = false;
}

async function getSession() {
  try {
    await authStore.fetchSession();
  } catch (err) {
    const error = errors.get(err);
    if (error.status === 401) {
      logout();
    } else if (error.data) {
      notify.pushError(error.data);
    }
  }
}

async function callKeepAlive() {
  try {
    await authStore.extendSession();
  } catch (err) {
    const error = errors.get(err);
    if (error.status === 401) {
      logout();
    } else if (error.data) {
      notify.pushError(error.data);
    }
  }
}

const checkApiSession = () => {
  if (idle.value || idleModalOpened.value) {
    getSession();
  } else {
    callKeepAlive();
  }
};

useIntervalFn(() => {
  if (!authStore.session.active) {
    if (idleModalOpened.value) {
      closeModal();
      router.push({ name: 'sessionEnded' });
    }
    return;
  }
  if (authStore.session.secondsToLive < 1) {
    logout();
    closeModal();
    return;
  }
  if (authStore.session.secondsToLive < authStore.session.secondsToCountdown) {
    if (!idleModalOpened.value) {
      openModal();
    }
  } else if (idleModalOpened.value) {
    closeModal();
    return;
  }
  const refreshIntervals = authStore.session.secondsToLive % secondsCheckApiInterval === 0;
  const refreshBeforeWarn =
    authStore.session.secondsToLive - 3 < authStore.session.secondsToCountdown && !idle.value;
  const refreshBeforeLogout = authStore.session.secondsToLive === 3;
  if (refreshIntervals || refreshBeforeWarn || refreshBeforeLogout) {
    checkApiSession();
  }
  authStore.session.secondsToLive -= 1;
}, 1000);

async function continueSession() {
  try {
    await authStore.extendSession();
    notify.pushSuccess($t('lx.shell.notifications.sessionContinued'));
  } catch (err) {
    notify.pushError($t('lx.shell.notifications.sessionContinuedFailed'));
    if (err.response?.status === 401) {
      logout();
    }
  } finally {
    closeModal();
  }
}

invoke(async () => {
  // @ts-ignore
  await until(() => authStore.showSessionEndCountdown).toBe(true);
  notify.pushWarning($t('lx.shell.notifications.sessionEndingSoon'));
});

function idleModalPrimary() {
  continueSession();
}
function idleModalSecondary() {
  logout();
}
</script>
<template>
  <div>
    <div>
      <LxShell
        :system-name="$t('title.fullName')"
        :system-subheader="$t('title.subheader')"
        :system-name-short="systemName"
        :user-info="userInfo"
        :nav-items="nav"
        :nav-items-selected="selectedNavItems"
        :mode="shellMode"
        :page-label="pageTitle"
        :page-description="pageDescription"
        :page-back-button-visible="showBackButton"
        :page-breadcrumbs="breadcrumbs"
        :page-index-path="{ name: 'dashboard' }"
        :environment="shellEnvironment"
        :has-language-picker="false"
        :has-alerts="false"
        :has-help="false"
        :has-theme-picker="true"
        :has-global-search="true"
        :global-search-items="globalSearch.items.value"
        :global-search-loading="globalSearch.loading.value"
        @global-search="globalSearch.search"
        @global-search-details-click="openSearchPage"
        :has-login-button="hasLoginButton"
        :hideHeaderText="!viewStore?.isHeaderShown"
        :navigating="appStore.$state.isNavigating"
        :showIdleModal="idleModalOpened"
        :secondsToLive="authStore.session.secondsToLive"
        :confirmDialogData="confirmStore"
        :confirmPrimaryButtonBusy="false"
        :confirmPrimaryButtonDestructive="true"
        v-model:notifications="notify.notifications"
        v-model:navBarSwitch="navBarSwitch"
        @confirmModalClose="confirmModalClosed"
        @go-home="goHome"
        @go-back="goBack"
        @log-out="openConfirmModal"
        @idleModalPrimary="idleModalPrimary"
        @idleModalSecondary="idleModalSecondary"
        @settingsClick="router.push({ name: 'accessibilitySettings' })"
        :texts="shellTexts()"
        @logInClick="router.push({ name: 'login' })"
      >
        <template #logoSmall>
          <img id="logo-light" src="/imgs/logo-50-dark.svg" alt="Logo" />
          <img id="logo-dark" src="/imgs/logo-50.svg" alt="Logo" />
          <img id="logo-contrast" src="/imgs/logo-50-contrast.svg" alt="Logo" />
        </template>

        <template #footer>
          <SiteMapFooter />
          <CookiesConsent />
        </template>
        <router-view />
      </LxShell>
    </div>
  </div>
</template>
