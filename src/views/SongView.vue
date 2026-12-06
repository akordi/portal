<script setup>
import {
  LxButton,
  lxDateUtils,
  LxForm,
  LxList,
  LxLoaderView,
  LxModal,
  LxCheckbox,
  LxRow,
  LxSection,
  LxStateDisplay,
  LxTextInput,
  LxToolbar,
  LxToolbarGroup,
} from '@akordi/lx-ui';
import {
  computed,
  defineAsyncComponent,
  inject,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  watch,
} from 'vue';
import { useHead } from '@vueuse/head';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';

import { event as gtagEvent } from 'vue-gtag';
import ChordSvg from '@/components/ChordSvg.vue';
import siteOrigin from '@/utils/siteOrigin';
import SongTags from '@/components/SongTags.vue';
import songLink from '@/utils/songLink';
import { listTexts } from '@/utils/texts';
import { youtubeId } from '@/utils/chordSync';
import { hasPlayableChords } from '@/utils/chordName';
import useAccountPreferencesStore from '@/stores/useAccountPreferencesStore';
import useAuthStore from '@/stores/useAuthStore';
import akordiAdminListService from '@/services/songbookService';
import akordiService from '@/services/akordiService';
import chordsService from '@/services/chordsService';
import useNotifyStore from '@/stores/useNotifyStore';
import useSettingsStore from '@/stores/useSettingsStore';
import useSongStore from '@/stores/useSongStore';
import useViewStore from '@/stores/useViewStore';
import { songHeader, songUrlParam as songUrlParamOf } from '@/ssr/prefetch';

const AbcViewer = defineAsyncComponent(() => import('@/components/AbcViewer.vue'));

const translate = useI18n();
const $t = translate.t;
const viewStore = useViewStore();
const notificationStore = useNotifyStore();
const settingsStore = useSettingsStore();
const songStore = useSongStore();
const relatedItems = computed(() =>
  songStore.relatedSongs.map((related) => ({
    id: String(related.id),
    title: related.title,
    href: songLink(related),
  }))
);
const accountPreferencesStore = useAccountPreferencesStore();
const router = useRouter();
const route = useRoute();
const appConfig = inject('appConfig', null);
const authStore = useAuthStore();
const isAuthorized = authStore.isAuthenticated();
const addToListModal = ref();
const createSongbookModal = ref();
const authRequiredModal = ref();
const userLists = ref([]);
const loadingLists = ref(false);
const userListSelected = ref([]);
const selectedLists = ref([]);
const loadingStates = ref({}); // To track per-list loading
const newSongbookName = ref('');
const creatingSongbook = ref(false);
const songUrlParam = computed(() => route.params.url);
// The song this page is for, when it was already fetched: during SSR the
// route prefetch (src/ssr/prefetch.js) filled the store before rendering, and
// in the browser that state arrives via window.__INITIAL_STATE__ (main.js).
// Rendering from it synchronously in setup is what lets the client's first
// render match the server HTML, so hydration keeps the lyrics on screen
// instead of wiping them for a loader while the song is fetched again.
const prefetchedSong = songStore.songFor(songUrlParam.value);
const bodyTransposedIndex = ref(0);
const item = ref({});
const loading = ref(!prefetchedSong);

// Head tags must be registered synchronously in setup(): useHead() relies on
// inject() to find the per-request head instance created in createApp.js.
// Calling it after an await inside loadSong() has no active component
// instance, so Unhead falls back to a process-global shared head — on the
// server, concurrent requests then write into the wrong head and the song
// <title>/description/og/canonical tags are lost. applySong() only fills
// these refs; the computed input stays empty (contributing no tags, so the
// App-level generic title applies) until the song has loaded.
const pageTitle = ref('');
const metaDescription = ref('');
const canonicalUrl = ref('');
// MusicComposition structured data, built only from fields the model
// actually has — no genre/duration/ISRC/album, don't fabricate those.
const musicJsonLd = computed(() => {
  const song = item.value;
  if (!song.title) {
    return null;
  }
  const node = {
    '@context': 'https://schema.org',
    '@type': 'MusicComposition',
    name: song.title,
    url: canonicalUrl.value,
  };
  if (song.mainArtist?.title) {
    node.byArtist = { '@type': 'MusicGroup', name: song.mainArtist.title };
  }
  if (song.composers?.length > 0) {
    node.composer = song.composers.map((author) => ({ '@type': 'Person', name: author.title }));
  }
  if (song.poets?.length > 0) {
    node.lyricist = song.poets.map((author) => ({ '@type': 'Person', name: author.title }));
  }
  if (song.createdDate) {
    node.datePublished = song.createdDate;
  }
  if (song.updatedDate) {
    node.dateModified = song.updatedDate;
  }
  if (song.bodyLyrics) {
    node.lyrics = { '@type': 'CreativeWork', text: song.bodyLyrics };
  }
  return node;
});
useHead(
  computed(() =>
    pageTitle.value
      ? {
          title: pageTitle.value,
          link: [{ rel: 'canonical', href: canonicalUrl.value }],
          meta: [
            { name: 'description', content: metaDescription.value },
            { property: 'og:title', content: pageTitle.value },
            { property: 'og:description', content: metaDescription.value },
            { property: 'og:url', content: canonicalUrl.value },
            {
              name: 'robots',
              content: item.value.indexable === false ? 'noindex,follow' : 'index,follow',
            },
          ],
          script: musicJsonLd.value
            ? [{ type: 'application/ld+json', children: JSON.stringify(musicJsonLd.value) }]
            : [],
        }
      : {}
  )
);
const hasChords = ref(false);
const chords = ref([]);
const hasAbc = computed(() => item.value.bodyAbc);

// Play-along: derived from the loaded song. youtubeLink is stored as a bare
// 11-char video id, so expand it to a watch URL that youtubeId() understands.
// chordTimeline may be null/absent → segments default to empty.
const videoUrl = computed(() =>
  item.value.youtubeLink ? `https://www.youtube.com/watch?v=${item.value.youtubeLink}` : ''
);
const segments = computed(() => item.value.chordTimeline?.segments ?? []);
// A song is playable only with a resolvable video AND at least one chord segment.
const playable = computed(() => !!youtubeId(videoUrl.value) && hasPlayableChords(segments.value));
const fontSize = ref(1);

// Auto-fit: the sheet is pre/monospace so chords stay aligned over the right
// syllables, which means long lines can't wrap — on a narrow phone a song
// with ordinary-length lines can still run past the edge. Rather than block
// that per viewport width, measure the longest rendered line against what's
// actually available and shrink proportionally, only as much as needed.
// `white-space: pre`/monospace means width scales ~linearly with font-size,
// so one read-only measurement (see fitLyricsToWidth) is enough — no
// iterative resize loop required.
const lyricsEl = ref(null);
const autoFitScale = ref(1);
const AUTO_FIT_FLOOR = 0.7; // below this, legibility loses to width; let the
// existing horizontal-scroll fallback (#song-view-form .lx-main) take over.
// The sheet stays visibility:hidden (not display:none — still laid out and
// measurable) until the auto-fit scale for the *current* content is known, so
// the first thing a reader ever sees is already the corrected size instead of
// a full-size flash that then shrinks — that flash was a real layout shift.
const lyricsReady = ref(false);

function fitLyricsToWidth() {
  const el = lyricsEl.value;
  if (!el) return;
  try {
    // Measure against the element's own box, not an ancestor (e.g. the
    // scrollable .lx-main wrapper): lx-ui's compact-form grid sizes that box
    // a little narrower than .lx-main itself, so an ancestor reads as more
    // room than is actually there and under-shrinks the text by that gap.
    const available = el.clientWidth;
    if (!available) return;
    // Read-only: derive the natural (fontSize.value-only, no auto-fit) width
    // from current computed values rather than touching any style directly.
    // em is relative to the parent's computed font-size, so that plus the
    // currently rendered font-size (self-consistent with the current
    // scrollWidth, whatever scale is actually painted right now) is enough
    // to back it out — this function can run twice back to back (mount,
    // then the watcher below, both reacting to the same content load), and
    // dividing the current scrollWidth by autoFitScale's in-memory value
    // directly, instead of the rendered font-size, read a stale scrollWidth
    // against an already-updated ref in that case and oscillated between
    // two wrong answers rather than converging.
    const parentPx = parseFloat(getComputedStyle(el.parentElement).fontSize);
    const currentRenderedPx = parseFloat(getComputedStyle(el).fontSize);
    if (!parentPx || !currentRenderedPx) return;
    const naturalWidth = el.scrollWidth * ((parentPx * fontSize.value) / currentRenderedPx);
    const needed = available / naturalWidth;
    autoFitScale.value = Number(Math.min(1, Math.max(AUTO_FIT_FLOOR, needed)).toFixed(3));
  } finally {
    // Reveal even when a guard above returned early (e.g. a genuinely
    // zero-width box): showing the sheet un-corrected beats hiding it
    // forever over an edge case the auto-fit can't measure.
    lyricsReady.value = true;
  }
}

const lyricsFontSize = computed(() => `${(fontSize.value * autoFitScale.value).toFixed(3)}em`);
const lyricsVisibility = computed(() => (lyricsReady.value ? 'visible' : 'hidden'));

let resizeTimeout = null;
const handleWindowResize = () => {
  clearTimeout(resizeTimeout);
  resizeTimeout = setTimeout(fitLyricsToWidth, 150);
};

watch(
  () => [item.value.bodyWithMarkup, fontSize.value],
  () => nextTick(fitLyricsToWidth),
  { flush: 'post' }
);

const offsetFormatted = computed(() => {
  if (bodyTransposedIndex.value > 0) {
    return `+${bodyTransposedIndex.value}`;
  }
  if (bodyTransposedIndex.value < 0) {
    return `${bodyTransposedIndex.value}`;
  }
  return '+0'; // + is added just to avoid shift of the text
});

// A restored (or manually applied) transposition silently changes the key the
// sheet is rendered in, so the page has to say so — see the badge above the
// sheet and the highlighted toolbar label + reset action in the footer.
const isTransposed = computed(() => bodyTransposedIndex.value !== 0);
const transposedStateDictionary = computed(() => [
  {
    value: 'transposed',
    displayName: $t('pages.akordiSongView.transposed.badge', { offset: offsetFormatted.value }),
    displayType: 'blue-full',
    displayShape: 'circle',
    title: $t('pages.akordiSongView.transposed.tooltip', { offset: offsetFormatted.value }),
  },
]);

const autoScrollerSpeed = ref(0);
const TARGET_FPS = 60;
const FRAME_INTERVAL = 1000 / TARGET_FPS;

let speedPxPerSec = 0;
let rafId = null;
let lastFrame = null;
let restartingTimeout = null;
const timeoutLength = 400; // ms
let leftover = 0;
const pauseAutoScroll = ref(false);

const autoScrollerSpeedFormatted = computed(() => {
  if (autoScrollerSpeed.value > 0) {
    return `+${autoScrollerSpeed.value}`;
  }
  return '+0'; // + is added just to avoid shift of the text
});

const autoScrollerIcon = computed(() => {
  if (autoScrollerSpeed.value === 1) {
    return 'status-one-outline';
  }
  if (autoScrollerSpeed.value === 2) {
    return 'status-two-outline';
  }
  if (autoScrollerSpeed.value === 3) {
    return 'status-three-outline';
  }
  if (autoScrollerSpeed.value === 4) {
    return 'status-four-outline';
  }
  if (autoScrollerSpeed.value === 5) {
    return 'status-five-outline';
  }
  return 'play';
});

const autoScrollerUp = () => {
  if (autoScrollerSpeed.value >= 5) {
    autoScrollerSpeed.value = 0;
    return;
  }
  autoScrollerSpeed.value += 1;
  gtagEvent('autoscroll', { speed: autoScrollerSpeed.value, song: songUrlParam.value });
};

function artistLink(artist) {
  return {
    name: 'akordiArtistView',
    params: { url: artist.url.replace(/^\/band\//, '') },
  };
}

function applyTranspose(offset) {
  lyricsReady.value = false;
  bodyTransposedIndex.value = offset;
  item.value.bodyWithMarkup = chordsService.transpose(item.value.body, bodyTransposedIndex.value);
  hasChords.value = item.value.bodyWithMarkup?.indexOf('<b>') !== -1;
  if (hasChords.value) {
    chords.value = chordsService.extractChords(item.value.bodyWithMarkup);
    chords.value = [...chords.value];
  } else {
    chords.value = [];
  }
}

async function persistTranspose() {
  if (!isAuthorized || !item.value.id) {
    return;
  }
  try {
    await accountPreferencesStore.saveSongTransposeOffset(item.value.id, bodyTransposedIndex.value);
  } catch (err) {
    notificationStore.pushError($t('pages.akordiSongView.transposeSaveError'));
  }
}

async function saveInstrument(instrument) {
  settingsStore.showChords = true;
  settingsStore.instrument = instrument;
  if (!isAuthorized) {
    return;
  }
  try {
    await accountPreferencesStore.saveInstrument(instrument);
  } catch (err) {
    notificationStore.pushError($t('pages.userProfile.preferences.saveError'));
  }
}

function levelToPxSpeed(level) {
  const basePxByLevel = {
    1: 10,
    2: 20,
    3: 40,
    4: 60,
    5: 80,
  };
  const pixelsPerStep = basePxByLevel[level] || 0;
  return pixelsPerStep;
}

function frame(now) {
  if (!lastFrame) lastFrame = now;

  const elapsed = now - lastFrame;

  const dist = speedPxPerSec * (elapsed / 1000) + leftover;
  const whole = Math.trunc(dist);
  leftover = dist - whole;

  if (whole) window.scrollBy({ top: whole, behavior: 'instant' });

  lastFrame = now - (elapsed % FRAME_INTERVAL);

  rafId = requestAnimationFrame(frame);
}

function resetAnimationFrames() {
  cancelAnimationFrame(rafId);
  rafId = null;
  lastFrame = null;
}

function stopAutoScroll() {
  speedPxPerSec = 0;
  autoScrollerSpeed.value = 0;
  resetAnimationFrames();
}

function startAutoScroll() {
  pauseAutoScroll.value = false;
  resetAnimationFrames();
  rafId = requestAnimationFrame(frame);
}

function shouldIgnoreEvent(event) {
  if (event.target && (event.target.matches('.lx-button') || event.target.closest('.lx-button'))) {
    return true;
  }
  return false;
}

const handleScrollInterruption = (event) => {
  if (shouldIgnoreEvent(event)) {
    return;
  }
  resetAnimationFrames();
};
const handleScrollRestart = () => {
  clearTimeout(restartingTimeout);
  if (!rafId && autoScrollerSpeed.value > 0) {
    pauseAutoScroll.value = true;
    restartingTimeout = setTimeout(() => startAutoScroll(), timeoutLength);
  }
};
// Store event listeners for cleanup
const eventListeners = [];
// Add event listeners with stored references
const addEventListeners = () => {
  // Stop on any manual scroll gesture
  ['wheel', 'touchstart', 'keydown'].forEach((evt) => {
    window.addEventListener(evt, handleScrollInterruption, { passive: true });
    eventListeners.push({ event: evt, handler: handleScrollInterruption });
  });
  // Resume scrolling after inactivity
  window.addEventListener('scroll', handleScrollRestart, { passive: true });
  eventListeners.push({ event: 'scroll', handler: handleScrollRestart });
  // Re-fit the lyrics sheet on rotate/resize — available width changed.
  window.addEventListener('resize', handleWindowResize, { passive: true });
  eventListeners.push({ event: 'resize', handler: handleWindowResize });
};
// Remove all event listeners
const removeEventListeners = () => {
  eventListeners.forEach(({ event, handler }) => {
    window.removeEventListener(event, handler);
  });
  eventListeners.length = 0;
  clearTimeout(resizeTimeout);
};

watch(autoScrollerSpeed, (level) => {
  speedPxPerSec = levelToPxSpeed(level);
  startAutoScroll();
});

// "Spēlēt līdzi" navigates to the chordgen page, which resolves this catalog
// song's own chord_timeline (see getChordgenSong's catalog fallback) — no
// inline player on this page anymore.
function goToPlayAlong() {
  gtagEvent('play_along', { song: songUrlParam.value });
  router.push({ name: 'chordGeneratorView', params: { id: item.value.id } });
}

const pagePath = computed(() => `/song/${songUrlParam.value}`);
const origin = siteOrigin(appConfig);

// Puts a fetched song on the page: the sheet, the document head and the
// layout header. Synchronous so it can run in setup for a prefetched song
// (both on the server and when hydrating) as well as after a client fetch.
function applySong(song) {
  item.value = { ...song, createdAt: lxDateUtils.formatDate(song.createdDate) };
  applyTranspose(0);

  // Any slug with the right id resolves to the song, so the canonical is
  // always the song's own URL, never the one requested.
  canonicalUrl.value = `${origin}${song.url}`;
  metaDescription.value = song.bodyLyrics?.slice(0, 150) || '';
  pageTitle.value = `${song.mainArtist.title} - ${song.title}`;

  const header = songHeader(song);
  viewStore.title = header.title;
  viewStore.description = header.description;
  viewStore.goBack = true;
  loading.value = false;
}

// A mismatched slug, client-side: replace it with the song's own URL,
// keeping the current route (a /search/, /top/ or /new/ list prefix stays).
// Server-side the same case is a real 301 — see src/ssr/prefetch.js.
function redirectToCanonicalSlug(song) {
  if (pagePath.value !== song.url) {
    router.replace({ name: route.name, params: { url: songUrlParamOf(song) } });
  }
}

// A signed-in visitor's saved transposition for this song — a personal
// preference, so it is applied only in the browser, on top of the sheet
// already rendered in its written key.
async function restoreTransposePreference() {
  if (!isAuthorized || !item.value.id) {
    return;
  }
  let transposeOffset = 0;
  try {
    const preferences = await accountPreferencesStore.getSongPreferences(item.value.id);
    transposeOffset = preferences.transposeOffset || 0;
  } catch (err) {
    notificationStore.pushError($t('pages.akordiSongView.transposeLoadError'));
  }
  applyTranspose(transposeOffset);
}

// Browser-only fetch, for a song the SSR render didn't hand over (client-side
// navigation, or a page whose SSR prefetch failed and rendered the shell).
const loadSong = async () => {
  try {
    const song = await songStore.load(songUrlParam.value);
    applySong(song);
    redirectToCanonicalSlug(song);
    await Promise.all([
      restoreTransposePreference(),
      songStore.loadRelated(song.mainArtist.id, song.id),
    ]);
  } catch (err) {
    notificationStore.pushError('Failed to load song');
    throw err;
  } finally {
    loading.value = false;
  }
};

const formActions = computed(() => {
  const nav = [
    {
      id: 'suggestEdit',
      icon: 'edit',
      name: $t('suggestEdit'),
      kind: 'additional',
    },
    {
      id: 'hideChords',
      icon: 'hidden',
      name: $t('pages.akordiSongView.hideChords.label'),
      title: $t('pages.akordiSongView.hideChords.description'),
      kind: 'additional',
    },
    {
      id: 'showGuitarChords',
      icon: 'config', // TODO: find better icon
      name: $t('pages.akordiSongView.showGuitarChords.label'),
      title: $t('pages.akordiSongView.showGuitarChords.description'),
      kind: 'additional',
    },
    {
      id: 'showUkuleleChords',
      icon: 'config', // TODO: find better icon
      name: $t('pages.akordiSongView.showUkuleleChords.label'),
      title: $t('pages.akordiSongView.showUkuleleChords.description'),
      kind: 'additional',
    },
    {
      id: 'showBaritoneUkuleleChords',
      icon: 'config', // TODO: find better icon
      name: $t('pages.akordiSongView.showBaritoneUkuleleChords.label'),
      title: $t('pages.akordiSongView.showBaritoneUkuleleChords.description'),
      kind: 'additional',
    },
  ];

  nav.push({
    id: 'addToList',
    icon: 'add',
    name: $t('pages.akordiSongView.addToList.label'),
    title: $t('pages.akordiSongView.addToList.description'),
    kind: 'additional',
  });

  if (hasAbc.value) {
    nav.push({
      id: 'showAbc',
      name: $t('pages.akordiSongView.showSheet.label'),
      title: $t('pages.akordiSongView.showSheet.description'),
      kind: 'additional',
    });
  }

  return nav;
});

async function createSongbookAndAddSong() {
  const name = newSongbookName.value.trim();
  if (!name) {
    notificationStore.pushError($t('pages.akordiSongView.createSongbook.nameRequired'));
    return;
  }

  creatingSongbook.value = true;
  try {
    const resp = await akordiAdminListService.save({ name });
    const list = {
      ...resp.data,
      id: String(resp.data.id),
      title: resp.data.name,
    };
    await akordiAdminListService.addSong(list.id, item.value.id);

    userLists.value.unshift(list);
    userListSelected.value.push(list.id);
    selectedLists.value = userListSelected.value.map((id) => String(id));
    newSongbookName.value = '';
    notificationStore.pushSuccess($t('pages.akordiSongView.createSongbook.success'));
    createSongbookModal.value?.close();
  } catch (err) {
    notificationStore.pushError($t('pages.akordiSongView.createSongbook.error'));
  } finally {
    creatingSongbook.value = false;
  }
}

function openCreateSongbookModal() {
  addToListModal.value?.close();
  createSongbookModal.value?.open();
}

function returnToAddToListModal() {
  if (isAuthorized) {
    addToListModal.value?.open();
  }
}

async function actionClicked(action) {
  const actionName = typeof action === 'string' ? action : action?.id;
  // Chokepoint for all song-page actions (transpose, hide chords, instrument switch, add-to-list).
  gtagEvent('song_action', { action: actionName, song: songUrlParam.value });

  if (actionName === 'addToList') {
    if (!isAuthorized) {
      authRequiredModal.value.open();
      return;
    }
    try {
      loadingLists.value = true;
      const resp = await akordiAdminListService.findAll();
      userLists.value = resp.data.map((list) => ({
        ...list,
        id: String(list.id),
        title: list.name,
      }));

      const songbooksResp = await akordiAdminListService.getSongSongbooks(item.value.id);
      userListSelected.value = songbooksResp.data || [];
      selectedLists.value = userListSelected.value?.map((id) => String(id));

      addToListModal.value.open();
    } catch (err) {
      notificationStore.pushError($t('errors.loadFailed'));
    } finally {
      loadingLists.value = false;
    }
  }
  if (actionName === 'cancel') {
    router.back();
  }
  if (actionName === 'close') {
    addToListModal.value?.close();
    createSongbookModal.value?.close();
    authRequiredModal.value?.close();
  }
  if (actionName === 'createSongbook') {
    await createSongbookAndAddSong();
  }
  if (actionName === 'authenticate') {
    await authStore.login(route.fullPath);
  }
  if (actionName === 'suggestEdit') {
    router.push({ name: 'songEdit', query: { id: item.value.id } });
  }
  if (actionName === 'hideChords') {
    settingsStore.showChords = !settingsStore.showChords;
  }
  if (actionName === 'showGuitarChords') {
    await saveInstrument('guitar');
  }
  if (actionName === 'showAbc') {
    settingsStore.showAbc = !settingsStore.showAbc;
  }
  if (actionName === 'showUkuleleChords') {
    await saveInstrument('ukulele');
  }
  if (actionName === 'showBaritoneUkuleleChords') {
    await saveInstrument('baritone-ukulele');
  }

  if (actionName === 'transposeUp') {
    bodyTransposedIndex.value += 1;
    if (bodyTransposedIndex.value > 11) {
      bodyTransposedIndex.value = 0; // 12 is back to original key
    }
    applyTranspose(bodyTransposedIndex.value);
    await persistTranspose();
  }
  if (actionName === 'transposeDown') {
    bodyTransposedIndex.value -= 1;
    if (bodyTransposedIndex.value < -11) {
      bodyTransposedIndex.value = 0; // 12 is back to original key
    }
    applyTranspose(bodyTransposedIndex.value);
    await persistTranspose();
  }
  if (actionName === 'transposeReset') {
    applyTranspose(0);
    await persistTranspose();
  }
  if (actionName === 'fontUp') {
    fontSize.value += 0.2;
  }
  if (actionName === 'fontDown') {
    fontSize.value -= 0.2;
  }
}

async function toggleListSelection(listId, value) {
  loadingStates.value[listId] = true;
  try {
    if (value) {
      await akordiAdminListService.addSong(listId, item.value.id);
      userListSelected.value.push(listId);
      notificationStore.pushSuccess($t('pages.akordiSongView.addToList.success'));
    } else {
      await akordiAdminListService.removeSong(listId, item.value.id);
      userListSelected.value = userListSelected.value.filter((id) => id !== listId);
      notificationStore.pushSuccess($t('pages.akordiSongView.removeFromList.success'));
    }
    selectedLists.value = userListSelected.value.map((id) => String(id));
  } catch (err) {
    if (value) {
      notificationStore.pushError($t('pages.akordiSongView.addToList.error'));
      // Revert checkbox state
      selectedLists.value = selectedLists.value.filter((id) => id !== String(listId));
    } else {
      notificationStore.pushError($t('pages.akordiSongView.removeFromList.error'));
      // Revert checkbox state
      if (!selectedLists.value.includes(String(listId))) {
        selectedLists.value.push(String(listId));
      }
    }
  } finally {
    loadingStates.value[listId] = false;
  }
}

if (prefetchedSong) {
  applySong(prefetchedSong);
}

onMounted(async () => {
  addEventListeners();
  // Covers the prefetched/SSR-hydrated case: the sheet is already in the DOM
  // at mount, so the content/fontSize watcher below never fires for it. For a
  // fresh client fetch this is a harmless no-op (nothing's rendered yet) —
  // the watcher catches the real content once loadSong() resolves.
  nextTick(fitLyricsToWidth);
  if (prefetchedSong) {
    // Already rendered (and hydrated) from the transferred state — no
    // refetch; only the browser-side extras remain.
    redirectToCanonicalSlug(prefetchedSong);
    await restoreTransposePreference();
    return;
  }
  await loadSong();
});

// The view stays mounted when navigating straight to another song (header
// search, related links), so load it here. flush: 'post' skips the run when
// the navigation leaves this view and it unmounts instead.
watch(
  () => akordiService.parseUrl(songUrlParam.value),
  (id, previousId) => {
    if (id === previousId) return;
    stopAutoScroll();
    loading.value = true;
    loadSong();
  },
  { flush: 'post' }
);

onUnmounted(() => {
  removeEventListeners();
  clearTimeout(restartingTimeout);
  stopAutoScroll();
  viewStore.$reset();
});
</script>
<style>
/* Fallback only: the lyrics sheet auto-fits its font-size to this container's
   width (see fitLyricsToWidth), but a song with an unreasonably long line
   still leans on horizontal scroll past the auto-fit floor, rather than
   going illegibly small. */
#song-view-form .lx-main {
  overflow-x: auto;
}

#song-view-form .pre {
  white-space: pre;
  font-family: monospace;
}

/* This footer only ever fills the custom slot (the transpose/font/autoscroll
   toolbar) — the other two LxForm footer areas (button row, overflow menu)
   stay empty. CSS grid's row-gap still reserves space around an empty
   track, though, so with 3 rows that's 2 unused 16px gaps of dead vertical
   space on a page where every px matters on a phone. Scoped to this form
   rather than touching lx-ui's shared footer grid, which other consumers
   may rely on as-is. */
#song-view-form .lx-form-grid-footer {
  row-gap: 0;
}

@media (max-width: 600px) {
  /* Hiding toolbar labels on small screens */
  #songToolbarGroup .toolbar-label {
    display: none;
  }
}

.lx-footer-slot .lx-divider {
  border-right: 1px solid var(--color-chrome);
  height: 100%;
}

.lx-footer-slot .toolbar-label {
  padding-left: 0.5rem;
  padding-right: 0.5rem;
}

#chords {
  margin-bottom: 1em;
}

.create-songbook-actions {
  margin-top: 1.25rem;
}

.song-related {
  margin-top: 1.5rem;
}

.song-related h2 {
  margin-bottom: 0.5rem;
}

/* Transposed-song indicator: the footer transpose label is picked out while
   the sheet is off its written key. The badge above the sheet needs no rules of
   its own — LxSection spacing and LxStateDisplay carry it. */
#songToolbarGroup .toolbar-label.transpose-active {
  color: var(--color-brand);
  font-weight: 600;
}

/* Play-along entry CTA — sits at the top of the song content. */
.play-along-cta {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}
.play-along-cta-hint {
  margin: 0;
}
</style>
<template>
  <LxLoaderView :loading="loading">
    <SongTags v-if="item.tags?.length > 0" id="songTags" :tags="item.tags" />
    <LxForm
      id="song-view-form"
      :role="null"
      :action-definitions="formActions"
      @action-click="actionClicked"
      :show-post-header-info="true"
      :show-pre-header-info="true"
      kind="compact"
      :sticky-header="false"
      :sticky-footer="true"
      :texts="{
        otherActions: $t('pages.akordiSongView.otherActions'),
        overflowMenu: $t('pages.akordiSongView.overflowMenu'),
      }"
    >
      <template #footer>
        <LxToolbarGroup id="songToolbarGroup">
          <LxToolbar :noBorders="true">
            <template #leftArea>
              <span class="lx-data toolbar-label" :class="{ 'transpose-active': isTransposed }">{{
                $t('pages.akordiSongView.transposeHeader', {
                  offset: offsetFormatted,
                })
              }}</span>
              <LxButton
                kind="ghost"
                variant="icon-only"
                icon="move-up"
                :label="$t('pages.akordiSongView.transposeUp.label')"
                @click="actionClicked('transposeUp')"
              />
              <LxButton
                kind="ghost"
                variant="icon-only"
                icon="move-down"
                :label="$t('pages.akordiSongView.transposeDown.label')"
                @click="actionClicked('transposeDown')"
              />
              <!-- Way back to the written key. Icon-only like every other
                   control in this toolbar: a text label cost ~150px of a
                   390px-wide sticky footer and pushed the autoscroll buttons
                   off screen. The badge above the sheet carries the wording. -->
              <LxButton
                v-if="isTransposed"
                id="transposeReset"
                kind="ghost"
                variant="icon-only"
                icon="reset"
                :label="$t('pages.akordiSongView.transposed.reset')"
                :title="$t('pages.akordiSongView.transposed.resetDescription')"
                @click="actionClicked('transposeReset')"
              />
              <div class="lx-divider"></div>
              <span class="lx-data toolbar-label">{{
                $t('pages.akordiSongView.fontUp.label')
              }}</span>
              <LxButton
                kind="ghost"
                variant="icon-only"
                icon="zoom-in"
                :label="$t('pages.akordiSongView.fontUp.label')"
                @click="actionClicked('fontUp')"
              />
              <LxButton
                kind="ghost"
                variant="icon-only"
                icon="zoom-out"
                :label="$t('pages.akordiSongView.fontDown.label')"
                @click="actionClicked('fontDown')"
              />
              <div class="lx-divider"></div>

              <span class="lx-data toolbar-label">{{
                $t('pages.akordiSongView.autoScroll.label', {
                  speed: autoScrollerSpeedFormatted,
                })
              }}</span>
              <LxButton
                kind="ghost"
                variant="icon-only"
                :icon="pauseAutoScroll ? 'pause' : autoScrollerIcon"
                :active="autoScrollerSpeed > 0"
                :label="$t('pages.akordiSongView.autoScroll.playDescription')"
                @click="autoScrollerUp"
              />
              <LxButton
                kind="ghost"
                variant="icon-only"
                icon="stop"
                :label="$t('pages.akordiSongView.autoScroll.stopDescription')"
                @click="autoScrollerSpeed = 0"
              />
            </template>
          </LxToolbar>
        </LxToolbarGroup>
      </template>
      <template #postHeader>
        {{ item.createdAt }}
      </template>
      <template #postHeaderInfo>
        <LxRow :label="$t('song.performer')" v-if="item.performers?.length > 0">
          <p class="lx-data">
            {{ item.performers.map((author) => author.title).join(', ') }}
          </p>
        </LxRow>
        <LxRow :label="$t('song.composer')" v-if="item.composers?.length > 0">
          <p class="lx-data">
            <template v-for="(author, index) in item.composers" :key="author.id">
              <router-link :to="artistLink(author)">{{ author.title }}</router-link><template
                v-if="index < item.composers.length - 1"
                >,
              </template>
            </template>
          </p>
        </LxRow>
        <LxRow :label="$t('song.poet')" v-if="item.poets?.length > 0">
          <p class="lx-data">
            <template v-for="(author, index) in item.poets" :key="author.id">
              <router-link :to="artistLink(author)">{{ author.title }}</router-link><template
                v-if="index < item.poets.length - 1"
                >,
              </template>
            </template>
          </p>
        </LxRow>
        <LxRow :label="$t('song.createdAt')">
          <p class="lx-data">{{ lxDateUtils.formatDateTime(item.createdDate) }}</p>
        </LxRow>
        <LxRow :label="$t('song.updatedAt')">
          <p class="lx-data">{{ lxDateUtils.formatDateTime(item.updatedDate) }}</p>
        </LxRow>
      </template>
      <!-- Transposed-song badge. It sits in the content, not in the form's
           #postHeader slot: LX collapses the header's pre/post groups into the
           header info popover at <=800px, which would hide the indicator on
           every phone — where most of this site's traffic is. -->
      <LxSection v-if="isTransposed" id="transposedNotice">
        <LxStateDisplay
          id="transposedState"
          value="transposed"
          :dictionary="transposedStateDictionary"
        />
      </LxSection>
      <!-- Play-along entry — a prominent CTA at the top of the song content,
           kept out of the crowded footer toolbar. Navigates to the chordgen
           page, which resolves this song's own chord_timeline. -->
      <LxSection v-if="playable" id="playAlongEnter">
        <div class="play-along-cta">
          <LxButton
            kind="primary"
            icon="play"
            :label="$t('pages.playAlong.toggle')"
            @click="goToPlayAlong"
          />
          <p class="lx-description play-along-cta-hint">{{ $t('pages.playAlong.hint') }}</p>
        </div>
      </LxSection>
      <LxSection v-show="hasAbc && settingsStore.showAbc" id="bodyAbc">
        <AbcViewer
          v-if="hasAbc"
          :abc="item.bodyAbc"
          @audio-unsupported="
            notificationStore.pushWarning($t('pages.akordiSongView.audioNotSupported'))
          "
        />
      </LxSection>
      <LxSection v-show="hasChords && settingsStore.showChords" id="chords">
        <div style="display: flex; flex-wrap: wrap; align-items: flex-start">
          <ChordSvg
            :chord="chord"
            :instrument="settingsStore.instrument"
            v-for="chord in chords"
            :key="chord"
          ></ChordSvg>
        </div>
      </LxSection>
      <!-- Lyrics/chord sheet: shown in read mode and kept below the player in
           play-along mode so you can still follow the words while playing. -->
      <LxSection id="body">
        <p
          class="pre"
          ref="lyricsEl"
          v-html="item.bodyWithMarkup"
          :style="{ fontSize: lyricsFontSize, visibility: lyricsVisibility }"
        ></p>
      </LxSection>
    </LxForm>
    <section class="song-related" v-if="relatedItems.length > 0">
      <h2>{{ $t('song.moreByArtist', { artist: item.mainArtist.title }) }}</h2>
      <LxList
        id="relatedSongs"
        list-type="2"
        icon="next"
        :items="relatedItems"
        name-attribute="title"
        :texts="listTexts()"
      />
    </section>
  </LxLoaderView>

  <LxModal
    ref="addToListModal"
    :label="$t('pages.akordiSongView.addToList.label')"
    size="m"
    :action-definitions="[{ id: 'close', name: $t('lx.shell.close'), kind: 'secondary' }]"
    @action-click="actionClicked"
  >
    <div v-for="list in userLists" :key="list.id">
      <LxCheckbox
        :id="'list-' + list.id"
        :label="list.title"
        :model-value="selectedLists.includes(String(list.id))"
        :disabled="loadingStates[list.id]"
        @update:model-value="(val) => toggleListSelection(list.id, val)"
      />
    </div>

    <div class="create-songbook-actions">
      <LxButton
        icon="add"
        kind="secondary"
        :label="$t('pages.akordiSongView.createSongbook.action')"
        @click="openCreateSongbookModal"
      />
    </div>
  </LxModal>

  <LxModal
    ref="createSongbookModal"
    :label="$t('pages.akordiSongView.createSongbook.title')"
    size="m"
    :action-definitions="[
      {
        id: 'createSongbook',
        name: $t('pages.akordiSongView.createSongbook.createAndAdd'),
        icon: 'add',
        busy: creatingSongbook,
      },
      { id: 'close', name: $t('lx.shell.close'), kind: 'secondary' },
    ]"
    @action-click="actionClicked"
    @close="returnToAddToListModal"
  >
    <LxRow :label="$t('pages.akordiSongView.createSongbook.name')">
      <LxTextInput
        v-model="newSongbookName"
        :placeholder="$t('pages.akordiSongView.createSongbook.placeholder')"
        @keyup.enter="createSongbookAndAddSong"
      />
    </LxRow>
  </LxModal>

  <LxModal
    ref="authRequiredModal"
    :label="$t('pages.akordiSongView.authRequired.title')"
    size="m"
    :actionDefinitions="[
      { id: 'authenticate', name: $t('pages.akordiSongView.authRequired.login'), icon: 'next' },
      { id: 'close', name: $t('cancel'), kind: 'secondary' },
    ]"
    @action-click="actionClicked"
  >
    <p class="lx-description">
      {{ $t('pages.akordiSongView.authRequired.description') }}
    </p>
  </LxModal>
</template>
