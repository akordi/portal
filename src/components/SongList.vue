<script setup>
import { LxList } from '@akordi/lx-ui';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import SongSectionPicker from '@/components/SongSectionPicker.vue';
import { songUrlParam } from '@/ssr/prefetch';
import useNotifyStore from '@/stores/useNotifyStore';
import useSongListStore from '@/stores/useSongListStore';
import useViewStore from '@/stores/useViewStore';
import { listTexts } from '@/utils/texts';

const props = defineProps({
  section: { type: String, required: true },
});

const $t = useI18n().t;
const viewStore = useViewStore();
const notificationStore = useNotifyStore();
const store = useSongListStore();
// Set when the server prefetched this list; otherwise loaded on mount.
const loaded = computed(() => store.section === props.section);
const loading = ref(!loaded.value);
const hasMore = computed(() => loaded.value && store.songs.length < store.total);
const items = computed(() =>
  loaded.value
    ? store.songs.map((song) => ({
        id: String(song.id),
        title: song.title,
        description: song.artist,
        href: { name: `${props.section}SongView`, params: { url: songUrlParam(song) } },
      }))
    : []
);

async function run(request) {
  loading.value = true;
  try {
    await request();
  } catch (err) {
    notificationStore.pushError($t(`pages.${props.section}.list.error`));
    throw err;
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  viewStore.goBack = true;
  if (!loaded.value) await run(() => store.load(props.section));
});
onBeforeUnmount(() => store.clear());
</script>
<template>
  <SongSectionPicker :current="section" />
  <LxList
    icon="next"
    id="songList"
    list-type="2"
    :loading="loading"
    :items="items"
    name-attribute="title"
    description-attribute="description"
    :show-load-more="hasMore"
    @load-more="run(store.loadMore)"
    :texts="listTexts()"
  >
  </LxList>
</template>
