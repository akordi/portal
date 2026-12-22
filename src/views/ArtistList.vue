<script setup>
import akordiService from '@/services/akordiService';
import { LxList, LxLoaderView, LxValuePicker } from '@akordi/lx-ui';
import { onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { listTexts } from '@/utils/texts';

import { useRoute, useRouter } from 'vue-router';

import useNotifyStore from '@/stores/useNotifyStore';
import useViewStore from '@/stores/useViewStore';

const router = useRouter();
const route = useRoute();
const translate = useI18n();
const $t = translate.t;
const viewStore = useViewStore();
const letter = ref(route.params.letter || '0');
const notificationStore = useNotifyStore();
const items = ref([]);
const loading = ref(true);
const page = ref(0);
const hasMore = ref(false);
const letters = ref([]);
const loadingLetters = ref(true);

async function loadLetters() {
  try {
    const resp = await akordiService.getArtistLetters();
    letters.value = [
      {
        id: '0',
        name: '0',
        clickable: true,
      },
      ...resp.data.map((l) => ({
        id: l.toLowerCase(),
        name: l.toUpperCase(),
        clickable: true,
      })),
    ];
  } catch (err) {
    // skip
  } finally {
    loadingLetters.value = false;
  }
}

async function loadArtists() {
  const requestedLetter = letter.value;
  try {
    loading.value = true;
    const resp = await akordiService.getArtists({
      size: 200,
      page: page.value,
      letter: requestedLetter,
      sort: 'title,asc',
    });
    if (requestedLetter !== letter.value) return;

    if (page.value === 0) {
      items.value = resp.data.content.map((artist) => ({
        ...artist,
        clickable: true,
        title: `${artist.title} (${artist.songCount})`,
      }));
    } else {
      items.value.push(
        ...resp.data.content.map((artist) => ({
          ...artist,
          clickable: true,
          title: `${artist.title} (${artist.songCount})`,
        }))
      );
    }
    hasMore.value = resp.data.totalElements > items.value.length;
  } catch (err) {
    notificationStore.pushError($t('pages.songSearch.search.error'));
    throw err;
  } finally {
    if (requestedLetter === letter.value) loading.value = false;
  }
}

function actionClicked(action, id) {
  if (action === 'click') {
    const item = items.value.find((i) => i.id === +id);
    item.url = item.url.replace(/^\/band\//, '');
    router.push({ name: 'akordiArtistView', params: { url: item.url } });
  }
}

function loadMore() {
  page.value += 1;
  loadArtists();
}
function changeLetter(id) {
  if (!id || id === route.params.letter) return;
  router.push({ name: 'akordiArtistLetter', params: { letter: id } });
}
watch(
  () => route.params.letter,
  (value) => {
    letter.value = value || '0';
    page.value = 0;
    loadArtists();
  },
  { flush: 'post' }
);

onMounted(async () => {
  await loadLetters();
  loadArtists();
  viewStore.goBack = true;
});
</script>
<style>
/* Letter context switchers on /find/0 dissapears on small screens */
.lx-content-switcher-wrapper .lx-content-switcher-item {
  min-width: 44px;
}
</style>
<template>
  <LxLoaderView :loading="loadingLetters">
    <LxValuePicker
      variant="tags"
      @update:modelValue="changeLetter"
      :items="letters"
      :model-value="letter"
    />
  </LxLoaderView>
  <br />
  <!-- After the letters: the picker's height varies by site and would push the list down -->
  <LxList
    icon="next"
    v-if="!loadingLetters"
    id="id"
    :loading="loading"
    list-type="2"
    :show-load-more="hasMore"
    @load-more="loadMore"
    v-model:items="items"
    name-attribute="title"
    @action-click="actionClicked"
    :texts="listTexts()"
  >
  </LxList>
</template>
