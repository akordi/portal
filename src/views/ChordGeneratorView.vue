<script setup>
import { LxButton, LxLoaderView, LxRating } from '@akordi/lx-ui';
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';

import ChordPlayer from '@/components/ChordPlayer.vue';
import chordgenSongService from '@/services/chordgenSongService';
import useAccountPreferencesStore from '@/stores/useAccountPreferencesStore';
import useAuthStore from '@/stores/useAuthStore';
import useNotifyStore from '@/stores/useNotifyStore';
import useSettingsStore from '@/stores/useSettingsStore';
import useViewStore from '@/stores/useViewStore';

const $t = useI18n().t;
const route = useRoute();
const router = useRouter();
const viewStore = useViewStore();
const notificationStore = useNotifyStore();
const authStore = useAuthStore();
const settingsStore = useSettingsStore();
const accountPreferencesStore = useAccountPreferencesStore();

const loading = ref(true);
const song = ref({});
const myRating = ref(null);

// Only rendered when ratings exist — a "no ratings yet" line next to the
// rate-this-song control reads oddly, so the average row is simply hidden
// until the first rating lands.
const ratingSummary = computed(
  () => `${(song.value.averageRating || 0).toFixed(1)} (${song.value.ratingsCount})`
);

// Artist is optional — don't show a dangling "— Title" when it's blank.
const displayTitle = computed(() =>
  song.value.artist ? `${song.value.artist} — ${song.value.title}` : song.value.title || ''
);

async function loadSong() {
  try {
    loading.value = true;
    const resp = await chordgenSongService.findOne(route.params.id);
    song.value = resp.data;
    viewStore.title = displayTitle.value;
    viewStore.description = '';
    viewStore.goBack = true;
  } catch (err) {
    notificationStore.pushError($t('pages.chordGenerator.errors.loadFailed'));
  } finally {
    loading.value = false;
  }
}

async function loadMyRating() {
  try {
    const resp = await chordgenSongService.getMyRating(route.params.id);
    myRating.value = resp.data.rating ?? null;
  } catch (err) {
    // Own-rating fetch is a nice-to-have — leave the control unset on failure.
  }
}

// Catalog songs resolved through this page (song.songUrl set, see
// getChordgenSong's catalog fallback) can still be rated (song_chord_rating,
// separate from chordgen_song_rating) — this is just a shortcut back to the
// lyrics, not a "no rating here" signal.
function goToSong() {
  router.push({ name: 'akordiSongView', params: { url: song.value.songUrl } });
}

// Same behaviour as SongView/ChordsLibraryView: the choice applies immediately
// for everyone (device-local setting) and is also saved to the account
// preferences when signed in.
async function selectInstrument(instrument) {
  settingsStore.instrument = instrument;
  if (!authStore.isAuthorized) {
    return;
  }
  try {
    await accountPreferencesStore.saveInstrument(instrument);
  } catch (err) {
    notificationStore.pushError($t('pages.userProfile.preferences.saveError'));
  }
}

async function onRate(value) {
  const previous = myRating.value;
  myRating.value = value;
  try {
    const resp = await chordgenSongService.submitRating(route.params.id, value);
    song.value.averageRating = resp.data.averageRating;
    song.value.ratingsCount = resp.data.ratingsCount;
  } catch (err) {
    myRating.value = previous;
    notificationStore.pushError($t('pages.chordGenerator.errors.submitFailed'));
  }
}

onMounted(async () => {
  // Who is signed in may become known only after the page has opened.
  watch(
    () => authStore.isAuthorized,
    async (signedIn) => {
      if (signedIn) await loadMyRating();
    },
    { immediate: true }
  );
  await loadSong();
});
</script>

<template>
  <LxLoaderView :loading="loading">
    <!-- The page header (viewStore.title, set in loadSong) already shows the
         title — no need to repeat it here. -->
    <div v-if="song.songUrl" style="margin-bottom: 1rem">
      <LxButton kind="ghost" icon="undo" :label="$t('pages.playAlong.exit')" @click="goToSong" />
    </div>

    <ChordPlayer
      :video-url="song.youtubeUrl"
      :segments="song.segments"
      :duration="song.duration"
      show-diagrams
      has-transpose
      :instrument="settingsStore.instrument"
      @update:instrument="selectInstrument"
    />

    <div
      v-if="song.ratingsCount"
      style="display: flex; align-items: center; gap: 0.5rem; margin-top: var(--space-2000)"
    >
      <LxRating :model-value="song.averageRating || 0" read-only kind="5stars" :focusable="false" />
      <span class="lx-data">{{ ratingSummary }}</span>
    </div>

    <div
      v-if="authStore.isAuthorized"
      style="display: flex; align-items: center; gap: 0.5rem; margin-top: 0.5rem"
    >
      <span class="lx-label">{{ $t('pages.chordGenerator.rating.yours') }}</span>
      <LxRating :model-value="myRating || 0" kind="5stars" @update:model-value="onRate" />
    </div>
  </LxLoaderView>
</template>
