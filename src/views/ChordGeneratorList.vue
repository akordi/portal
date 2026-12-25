<script setup>
import chordgenSongService from '@/services/chordgenSongService';
import { LxButton, LxList, LxRating } from '@akordi/lx-ui';
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import useNotifyStore from '@/stores/useNotifyStore';
import useViewStore from '@/stores/useViewStore';
import { listTexts } from '@/utils/texts';

const router = useRouter();
const $t = useI18n().t;
const viewStore = useViewStore();
const notificationStore = useNotifyStore();
const items = ref([]);
const loading = ref(true);
const hasMore = ref(false);
const page = ref(0);
const PAGE_SIZE = 20;

function mapSong(song) {
  return {
    ...song,
    id: String(song.id),
    // Artist is optional — don't show a dangling "— Title" when it's blank.
    title: song.artist ? `${song.artist} — ${song.title}` : song.title,
    averageRating: song.averageRating ?? 0,
    ratingsCount: song.ratingsCount ?? 0,
    clickable: true,
  };
}

// Always newest-first, exactly as returned by the API — never re-sorted
// client-side, even though rating is displayed alongside each entry.
async function loadItems() {
  try {
    loading.value = true;
    const resp = await chordgenSongService.findAll({ size: PAGE_SIZE, page: page.value });
    const mapped = resp.data.content.map(mapSong);
    if (page.value === 0) {
      items.value = mapped;
    } else {
      items.value.push(...mapped);
    }
    hasMore.value = items.value.length < resp.data.totalElements;
  } catch (err) {
    notificationStore.pushError($t('pages.chordGenerator.errors.loadFailed'));
  } finally {
    loading.value = false;
  }
}

function loadMore() {
  page.value += 1;
  loadItems();
}

function actionClicked(action, id) {
  if (action === 'click') {
    router.push({ name: 'chordGeneratorView', params: { id } });
  }
}

onMounted(async () => {
  viewStore.title = $t('pages.chordGenerator.title');
  viewStore.description = $t('pages.chordGenerator.description');
  viewStore.goBack = true;
  await loadItems();
});
</script>

<template>
  <LxList
    icon="next"
    id="chordGeneratorList"
    list-type="2"
    v-model:items="items"
    id-attribute="id"
    :loading="loading"
    :show-load-more="hasMore"
    :texts="{ ...listTexts(), noItems: $t('pages.chordGenerator.empty'), noItemsDescription: ' ' }"
    @load-more="loadMore"
    @action-click="actionClicked"
  >
    <template #toolbar>
      <LxButton
        icon="add"
        :label="$t('pages.chordGenerator.add')"
        @click="router.push({ name: 'chordGeneratorSubmit' })"
      />
    </template>
    <template #customItem="{ title, averageRating, ratingsCount }">
      <p class="lx-primary">{{ title }}</p>
      <!-- Rating shown only once a song has been rated — empty stars with a
           "no ratings" note next to every fresh song read as clutter. -->
      <div
        v-if="ratingsCount > 0"
        class="lx-secondary"
        style="display: flex; align-items: center; gap: var(--space-0500)"
      >
        <LxRating :model-value="averageRating" read-only kind="5stars" :focusable="false" />
        <span>{{ `${averageRating.toFixed(1)} (${ratingsCount})` }}</span>
      </div>
    </template>
  </LxList>
</template>
