<script setup>
import { LxButton, LxLoaderView, LxRating } from '@akordi/lx-ui';
import { computed, inject, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';

import ChordPlayer from '@/components/ChordPlayer.vue';
import PlayAlongLyrics from '@/components/PlayAlongLyrics.vue';
import chordgenSongService from '@/services/chordgenSongService';
import configBool from '@/utils/configBool';
import { activeCueAt, transposedRows } from '@/utils/playAlongLyrics';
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

const lyricsEnabled = configBool(inject('appConfig', null)?.playAlongLyricsEnabled);

const loading = ref(true);
const song = ref({});
const myRating = ref(null);

// Lyrics that follow the playback: the API sends them for a catalog song
// whose sheet matches the recording.
const transpose = ref(0);
const activeCue = ref(-1);
const lyrics = computed(() => (lyricsEnabled ? (song.value.lyrics ?? null) : null));
const lyricRows = computed(() =>
  lyrics.value ? transposedRows(lyrics.value.rows, transpose.value) : []
);

const player = ref(null);
const lyricsPanel = ref(null);
// The page moves to the lyrics once a song; after that it stays where the
// reader puts it.
let lyricsBroughtIntoView = false;

const cueStarts = computed(() => (lyrics.value?.cues ?? []).map((cue) => cue?.start ?? null));

function playFrom(time) {
  player.value.seekTo(time);
}

function onPlay() {
  if (!lyricsBroughtIntoView && lyricsPanel.value) {
    lyricsBroughtIntoView = true;
    lyricsPanel.value.bringIntoView();
  }
}

function onTimeUpdate(time) {
  if (lyrics.value) {
    activeCue.value = activeCueAt(lyrics.value.cues, time);
  }
}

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
    lyricsBroughtIntoView = false;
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
      ref="player"
      :video-url="song.youtubeUrl"
      :segments="song.segments"
      :duration="song.duration"
      show-diagrams
      has-transpose
      :instrument="settingsStore.instrument"
      v-model:transpose="transpose"
      @update:instrument="selectInstrument"
      @timeupdate="onTimeUpdate"
      @play="onPlay"
    >
      <PlayAlongLyrics
        v-if="lyricRows.length"
        ref="lyricsPanel"
        :rows="lyricRows"
        :active-cue="activeCue"
        :cue-starts="cueStarts"
        @seek="playFrom"
      />
    </ChordPlayer>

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
