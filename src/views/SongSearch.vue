<script setup>
import akordiService from '@/services/akordiService';
import { LxList, LxLoader, LxValuePicker } from '@akordi/lx-ui';
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { listTexts } from '@/utils/texts';
import { firstHighlight } from '@/utils/searchHighlight';
import SearchHighlight from '@/components/SearchHighlight.vue';

import { useRoute, useRouter } from 'vue-router';

import useNotifyStore from '@/stores/useNotifyStore';
import useViewStore from '@/stores/useViewStore';
import axios from 'axios';
import { event } from 'vue-gtag';

const router = useRouter();
const route = useRoute();
const translate = useI18n();
const $t = translate.t;
const viewStore = useViewStore();
const notificationStore = useNotifyStore();
const items = ref([]);
const loading = ref(false);
const pageSize = 10;
const searchString = ref('');
const totalCount = ref(0);

// Only report a search/search_no_results event once the user has settled on a
// query. LxList's debounce (useSearchDebounce in Toolbar.vue) only applies to
// searchSide="client" — for searchSide="server" (this list), @update:search-string
// fires on every keystroke, so every partial term (e.g. "Cir", "Circ", "Circen")
// was logged as its own event, whether or not it happened to have results. Defer
// the event and cancel it if another search starts first, so only the query the
// user actually stopped on is reported. This does not debounce the underlying
// search API call itself — that still fires per keystroke and relies on
// akordiService's abort-previous-request behaviour, which is fine for the UI but
// deliberately not what GA sees here.
const SEARCH_EVENT_SETTLE_DELAY = 2000;
let searchEventTimer = null;
function cancelPendingSearchEvent() {
  if (searchEventTimer) {
    clearTimeout(searchEventTimer);
    searchEventTimer = null;
  }
}
function reportSearchEvent(name, term) {
  searchEventTimer = setTimeout(() => {
    event(name, { search_term: term });
    searchEventTimer = null;
  }, SEARCH_EVENT_SETTLE_DELAY);
}

async function search(q, more = false) {
  searchString.value = q;
  if (!more) {
    totalCount.value = 0;
    // A fresh query means the user kept typing/searching, so drop any
    // event still pending from the previous term.
    cancelPendingSearchEvent();
  }
  if (!q) {
    items.value = [];
    return;
  }
  try {
    loading.value = true;
    let resp = await akordiService.search(q, {
      size: pageSize,
      skip: more ? items.value.length : 0,
    });
    if (resp.data.value.length === 0) {
      resp = await akordiService.search(`${q}*`, {
        size: pageSize,
        skip: more ? items.value.length : 0,
      });
    }
    // !more = a fresh query, not a "load more" page; only fresh queries are
    // reported, and only after SEARCH_EVENT_SETTLE_DELAY of no follow-up query.
    if (resp.data.value.length === 0) {
      if (!more) {
        items.value = [];
        reportSearchEvent('search_no_results', q);
      }
      return;
    }
    if (!more) reportSearchEvent('search', q);
    totalCount.value = resp.data['@odata.count'];
    const results = resp.data.value.map((song) => ({
      ...song,
      id: song.id,
      name: song.title,
      artistHighlight: firstHighlight(song, 'mainArtistTitle'),
      titleHighlight: firstHighlight(song, 'title'),
      lyricsHighlight: firstHighlight(song, 'bodyLyrics'),
      clickable: true,
    }));
    if (more) {
      items.value = items.value.concat(results);
    } else {
      items.value = results;
    }
  } catch (err) {
    if (axios.isCancel(err)) {
      return;
    }
    notificationStore.pushError($t('pages.songSearch.search.error'));
    throw err;
  } finally {
    loading.value = false;
  }
}

async function actionClicked(action, id) {
  if (action === 'click') {
    const item = items.value.find((i) => i.id === id);
    item.url = item.url.replace(/^\/song\//, '');
    router.push({
      name: 'songSearchSongView',
      params: { url: item.url },
      query: { q: searchString.value },
    });
  }
}

function hasMore() {
  return items.value.length < totalCount.value;
}
function loadMore() {
  search(searchString.value, true);
}
const currentSection = ref('songSearch');
watch(currentSection, (newVal) => {
  if (newVal === 'songSearch') {
    router.push({ name: 'songSearch' });
    return;
  }
  if (newVal === 'songListNew') {
    router.push({ name: 'songListNew' });
    return;
  }
  if (newVal === 'songListTop') {
    router.push({ name: 'songListTop' });
  }
});
// "All results" in the header search changes ?q= while this view is open.
watch(
  () => route.query.q,
  (q) => {
    if (q && q !== searchString.value) search(q);
  },
  { flush: 'post' }
);

onMounted(async () => {
  if (route.query.q) {
    searchString.value = route.query.q;
    search(route.query.q);
  }
  viewStore.goBack = true;
});
onUnmounted(() => {
  // Don't fire for a query the user abandoned by navigating away.
  cancelPendingSearchEvent();
});
</script>
<style>
.lx-loader-bar-header {
  display: none;
}

/* To fix CLS: the list's items arrive in lazy chunks after its load-more
   button, which would otherwise be pushed down past them */
.lx-list-wrapper:not(:has(.lx-list-item)) .lx-load-more-button {
  display: none;
}

/* To fix CLS */
.lx-loader-wrapper {
  display: block;
  min-height: 25px;
}

.pre {
  white-space: pre;
}

em {
  font-weight: bold;
  color: var(--color-data);
}
</style>
<template>
  <LxValuePicker
    variant="tags"
    v-model="currentSection"
    :items="[
      { id: 'songSearch', name: $t('pages.songSearch.title') },
      { id: 'songListNew', name: $t('pages.songListNew.title') },
      { id: 'songListTop', name: $t('pages.songListTop.title') },
    ]"
  />
  <div class="lx-divider"></div>
  <div class="lx-loader-wrapper">
    <LxLoader :loading="loading" variant="bar" />
  </div>
  <LxList
    id="song-search-list"
    id-attribute="id"
    list-type="1"
    v-model:items="items"
    :has-search="true"
    searchSide="server"
    @action-click="actionClicked"
    @update:search-string="search"
    :search-string="searchString"
    icon="next"
    :show-load-more="hasMore()"
    @load-more="loadMore"
    :texts="listTexts()"
  >
    <template
      #customItem="{ mainArtistTitle, title, artistHighlight, titleHighlight, lyricsHighlight }"
    >
      <p class="lx-primary">
        <SearchHighlight
          :highlight="artistHighlight"
          :value="mainArtistTitle"
          :search-string="searchString"
        />
        -
        <SearchHighlight :highlight="titleHighlight" :value="title" :search-string="searchString" />
      </p>
      <p class="lx-secondary pre">
        <SearchHighlight v-if="lyricsHighlight" :highlight="lyricsHighlight" />
      </p>
    </template>
  </LxList>
</template>
