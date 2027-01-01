import createAppInstance from '@/createApp';
import useAuthStore from '@/stores/useAuthStore';
import { lxPreloaded } from '@akordi/lx-ui';
import whenLoaded from '@/utils/asyncComponent';

import '@akordi/lx-ui/dist/styles/lx-reset.css';
import '@akordi/lx-ui/dist/styles/lx-fonts-carbon.css';
import '@akordi/lx-ui/dist/styles/lx-pt-carbon.css';
import '@akordi/lx-ui/dist/styles/lx-ut-carbon-light.css';
import '@akordi/lx-ui/dist/styles/lx-ut-carbon-dark.css';
import '@akordi/lx-ui/dist/styles/lx-ut-carbon-contrast.css';

import '@akordi/lx-ui/dist/styles/lx-buttons.css';
import '@akordi/lx-ui/dist/styles/lx-data-grid.css';
import '@akordi/lx-ui/dist/styles/lx-inputs.css';
import '@akordi/lx-ui/dist/styles/lx-steps.css';
import '@akordi/lx-ui/dist/styles/lx-forms.css';
import '@akordi/lx-ui/dist/styles/lx-notifications.css';
import '@akordi/lx-ui/dist/styles/lx-info-boxes.css';
import '@akordi/lx-ui/dist/styles/lx-info-wrappers.css';
import '@akordi/lx-ui/dist/styles/lx-modals.css';
import '@akordi/lx-ui/dist/styles/lx-loaders.css';
import '@akordi/lx-ui/dist/styles/lx-state-displays.css';
import '@akordi/lx-ui/dist/styles/lx-lists.css';
import '@akordi/lx-ui/dist/styles/lx-badges.css';
import '@akordi/lx-ui/dist/styles/lx-expanders.css';
import '@akordi/lx-ui/dist/styles/lx-tabs.css';
import '@akordi/lx-ui/dist/styles/lx-date-pickers.css';
import '@akordi/lx-ui/dist/styles/lx-animations.css';
import '@akordi/lx-ui/dist/styles/lx-master-detail.css';
import '@akordi/lx-ui/dist/styles/lx-ratings.css';
import '@akordi/lx-ui/dist/styles/lx-duration-inputs.css';
import '@akordi/lx-ui/dist/styles/lx-content-switchers.css';
import '@akordi/lx-ui/dist/styles/lx-popovers.css';

// Need only to hide console errors when running lx-ui locally
// import '@akordi/lx-ui/dist/lx-fonts/IBMPlexMono-SemiBold.woff';
// import '@akordi/lx-ui/dist/lx-fonts/IBMPlexSans-Light.woff';
// import '@akordi/lx-ui/dist/lx-fonts/IBMPlexSans-Regular.woff';
// import '@akordi/lx-ui/dist/lx-fonts/IBMPlexSans-SemiBold.woff';
// import '@akordi/lx-ui/dist/lx-fonts/IBMPlexMono-Regular.woff';
// import '@akordi/lx-ui/dist/lx-fonts/IBMPlexSans-Italic.woff';
//

import '@akordi/lx-ui/dist/styles/lx-map.css';
import '@akordi/lx-ui/dist/styles/lx-shell-grid.css';
import '@akordi/lx-ui/dist/styles/lx-shell-grid-public.css';
import '@akordi/lx-ui/dist/styles/lx-forms-grid.css';
import '@akordi/lx-ui/dist/styles/lx-treelist.css';
import '@akordi/lx-ui/dist/styles/lx-stack.css';
import '@akordi/lx-ui/dist/styles/lx-toggles.css';
import '@akordi/lx-ui/dist/styles/lx-value-pickers.css';
import '@akordi/lx-ui/dist/styles/lx-toolbars.css';

import '@/assets/styles.css';
import '@/assets/lx-pt-akordi.css';

// Pinia state serialized by the SSR render (see entry-server.js /
// server.mjs). Present only on server-rendered pages that prefetched data,
// in which case the existing markup is hydrated instead of replaced.
// eslint-disable-next-line no-underscore-dangle -- conventional SSR state global
const initialState = window.__INITIAL_STATE__;

const { app, router, pinia } = createAppInstance(window.config, {
  ssr: false,
  hydrate: Boolean(initialState),
});

if (initialState) {
  // Must happen before any store is instantiated (stores are created lazily
  // on first use, picking up whatever is in pinia.state.value for their id).
  Object.entries(initialState).forEach(([id, state]) => {
    pinia.state.value[id] = state;
  });
}

// Asked once, unless the server already did (its answer came with the state).
// Markup the server rendered as signed out must first be hydrated as signed
// out, so a hydrated page asks only after the mount.
const authStore = useAuthStore(pinia);
function askWhoIsSignedIn() {
  if (authStore.session.st === null) {
    authStore.fetchSession().catch(() => {
      // signed out
    });
  }
}
if (!initialState) askWhoIsSignedIn();

// lx-ui components are lazy chunks, and one not yet loaded when the page
// hydrates is re-created, shifting the layout. Routes name the ones their
// server-rendered markup needs in meta.hydrationPreload.
Promise.all([router.isReady(), lxPreloaded()])
  .then(() => Promise.all((router.currentRoute.value.meta.hydrationPreload || []).map(whenLoaded)))
  .then(() => app.mount('#app'))
  // eslint-disable-next-line no-console
  .catch((err) => console.error('Initial navigation failed:', err))
  .finally(askWhoIsSignedIn);
