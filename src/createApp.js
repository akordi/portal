import { createApp, createSSRApp } from 'vue';
import { createPinia } from 'pinia';
import { createI18n } from 'vue-i18n';
import { createHead } from '@vueuse/head';
import { createLx, LxShell, LxSection } from '@akordi/lx-ui';
import { createGtag } from 'vue-gtag';
import App from '@/App.vue';
import createAppRouter from '@/router';
import events from '@/router/events';
import lv from '@/locales/lv.json';
import lt from '@/locales/lt.json';
import ee from '@/locales/ee.json';
import es from '@/locales/es.json';
import configBool from '@/utils/configBool';
import gtagPageTracker from '@/utils/gtagPageTracker';
import { countryCode } from '@/utils/htmlLang';
import lxLocaleOptions, { lxGlobalTexts } from '@/utils/lxLocale';
import pluralRules from '@/utils/pluralRules';

/** Router base path for a publicUrl that may be absolute ('https://host/x/') or a bare path. */
export function routerBaseFor(config) {
  return config.publicUrl.includes('://') ? new URL(config.publicUrl).pathname : config.publicUrl;
}

/**
 * Builds one full app instance (app, router, i18n, head), parameterized by
 * config instead of reading window.config directly — the same factory is
 * used by the browser entry (main.js) and, with ssr: true, by a Node SSR
 * entry, where window/document don't exist. hydrate: true (client only)
 * hydrates existing server-rendered markup instead of replacing it.
 */
export default function createAppInstance(config, { ssr = false, hydrate = false } = {}) {
  // createSSRApp on the client too when hydrating server-rendered HTML — a
  // plain createApp().mount() wipes the container and re-renders from
  // scratch (the lyrics-disappear-then-reappear flash this avoids).
  const app = ssr || hydrate ? createSSRApp(App) : createApp(App);
  const pinia = createPinia();
  app.use(pinia);
  // SSR-safe access to config (window.config isn't available on the server) —
  // see e.g. SongView.vue's canonical URL / API base URL resolution.
  app.provide('appConfig', config);

  const router = createAppRouter({ base: routerBaseFor(config), ssr });
  // Markup the server rendered as signed out is first hydrated as signed out:
  // the browser asks who is signed in only once main.js says the page is up.
  let mounted = () => {};
  const afterMount = hydrate
    ? new Promise((resolve) => {
        mounted = resolve;
      })
    : undefined;
  events(router, { ssr, afterMount });
  app.use(router);

  // config.defaultLanguage comes from server.mjs's readConfig() on the server
  // and from window.config (index.html) in the browser. Both carry the same
  // raw DEFAULT_LANGUAGE, and countryCode normalizes it, so the server render
  // and hydration agree on the locale and on lx-ui's date formats below.
  const country = countryCode(config.defaultLanguage);
  const i18n = createI18n({
    legacy: false,
    locale: country,
    messages: { lv, lt, ee, es },
    pluralRules,
  });
  app.use(i18n);

  app.config.idPrefix = 'LX';
  app.use(createLx, {
    systemId: 'akordi',
    authUrl: config.authUrl,
    publicUrl: config.publicUrl,
    environment: config.environment,
    ...lxLocaleOptions(country),
    texts: lxGlobalTexts(i18n.global.t),
    preload: { components: [LxShell, LxSection], shellModes: ['public'] },
  });

  if (!ssr && configBool(config.gtagEnabled) && config.gtagId) {
    const $t = i18n.global.t;
    const gtag = createGtag({
      initMode: 'manual',
      tagId: config.gtagId,
      pageTracker: gtagPageTracker(router, $t),
    });
    app.use(gtag);
  }

  const head = createHead();
  app.use(head);

  return { app, router, i18n, head, pinia, mounted };
}
