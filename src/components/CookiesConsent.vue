<script setup>
import { LxButton } from '@akordi/lx-ui';
import { inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { addGtag, consentGrantedAll, useConsent } from 'vue-gtag';
import { useI18n } from 'vue-i18n';
import whenLoaded from '@/utils/asyncComponent';

const { t: $t } = useI18n();
const appConfig = inject('appConfig', null);

// vue-gtag's addGtag() queues the page's first page_view (and, for every
// navigation after, attaches a router.afterEach that queues one more) before
// it has even requested gtag.js — the fetch only starts afterward, awaited
// separately. A client-side navigation that lands inside that fetch window
// queues a second page_view onto the same still-unprocessed dataLayer, and
// GA4 can then fail to attribute a landing page for the session ("(not set)"
// in GA4 reports). Warming the exact same URL in the cache ahead of time
// collapses that window from "a real network fetch" to "a cache read",
// without changing when GA actually loads relative to consent.
function preloadGtagScript() {
  if (typeof document === 'undefined' || !appConfig?.gtagId) return;
  if (document.querySelector('link[data-gtag-preload]')) return;
  const link = document.createElement('link');
  link.rel = 'preload';
  link.as = 'script';
  link.href = `https://www.googletagmanager.com/gtag/js?id=${appConfig.gtagId}&l=dataLayer`;
  link.dataset.gtagPreload = 'true';
  document.head.appendChild(link);
}
// useConsent() itself triggers vue-gtag's GA bootstrap, as a side effect of
// reading `hasConsent`, for a returning visitor who already has a stored `_ga`
// consent cookie — there's no earlier hook to preload from for that path, so
// mirror the same cookie check it uses internally.
if (typeof document !== 'undefined' && document.cookie.includes('_ga=')) {
  preloadGtagScript();
}
const { hasConsent } = useConsent();

const showConsent = ref(false);
const wrapper = ref(null);

// The banner is fixed to the bottom of the viewport, exactly where the song
// page's sticky transpose/font/autoscroll toolbar sits. Publish the banner's
// height so that toolbar (and the end of the page) can sit above it instead of
// underneath it until the visitor answers.
const HEIGHT_VAR = '--cookie-banner-height';
let resizeObserver = null;

function setBannerHeight(px) {
  if (typeof document === 'undefined') return;
  if (px > 0) {
    document.documentElement.style.setProperty(HEIGHT_VAR, `${Math.ceil(px)}px`);
  } else {
    document.documentElement.style.removeProperty(HEIGHT_VAR);
  }
}

function stopTracking() {
  resizeObserver?.disconnect();
  resizeObserver = null;
  setBannerHeight(0);
}

watch(wrapper, (el) => {
  stopTracking();
  if (!el) return;
  setBannerHeight(el.offsetHeight);
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => setBannerHeight(el.offsetHeight));
    resizeObserver.observe(el);
  }
});

onBeforeUnmount(stopTracking);

async function accept() {
  showConsent.value = false;
  // Load analytics only after explicit consent
  preloadGtagScript();
  await addGtag();
  await consentGrantedAll('update');
}

async function reject() {
  showConsent.value = false;
}
onMounted(async () => {
  if (hasConsent.value) return;
  await whenLoaded(LxButton);
  showConsent.value = true;
});
</script>
<style>
.cookies-wrapper {
  background: var(--color-region);
  border-top: 2px solid var(--color-chrome);
  bottom: 0;
  left: 0;
  padding: 1.5rem;
  position: fixed;
  width: 100%;
  z-index: 1000;
}

.cookies-wrapper .cookies-content {
  max-width: fit-content;
  width: 100%;
  margin: 0 auto;
  display: flex;
  align-items: center;
  gap: var(--stack-gap, 1rem);
}
.cookies-wrapper .cookies-buttons {
  max-width: fit-content;
  display: flex;
  gap: var(--stack-gap, 1rem);
}
@media (max-width: 950px) {
  .cookies-wrapper .cookies-content {
    flex-direction: column;
  }
}
/* Phones: the banner took about a quarter of the screen. Trim the padding and
   gaps so more of the song stays visible while the banner is open. */
@media (max-width: 600px) {
  .cookies-wrapper {
    padding: 0.75rem 1rem;
  }
  .cookies-wrapper .cookies-content {
    gap: 0.75rem;
  }
  .cookies-wrapper .cookies-content p {
    margin: 0;
  }
}

/* While the banner is open (--cookie-banner-height is set by this component),
   keep sticky form footers -- the song page's transpose/font/autoscroll toolbar
   -- above it, and let the page scroll far enough that its end isn't hidden. */
/* `body` prefix outranks lx-forms-grid.css's own `bottom` regardless of which
   stylesheet loads last (SSR and client builds order them differently). */
body .lx-form-grid .lx-form-grid-footer-sticky {
  bottom: var(--cookie-banner-height, 0);
}
body {
  padding-bottom: var(--cookie-banner-height, 0);
}
</style>

<template>
  <div ref="wrapper" class="cookies-wrapper" v-if="showConsent">
    <div class="cookies-content">
      <p v-html="$t('cookieConsent.description')"></p>
      <div class="cookies-buttons">
        <LxButton
          :icon="null"
          kind="primary"
          :label="$t('cookieConsent.accept')"
          :title="$t('cookieConsent.accept')"
          @click="accept"
        ></LxButton>
        <LxButton
          :icon="null"
          kind="secondary"
          :label="$t('cookieConsent.reject')"
          :title="$t('cookieConsent.reject')"
          @click="reject"
        ></LxButton>
      </div>
    </div>
  </div>
</template>
