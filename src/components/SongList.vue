<script setup>
import akordiService from '@/services/akordiService';
import { LxList } from '@akordi/lx-ui';
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import { useRouter } from 'vue-router';

import SongSectionPicker from '@/components/SongSectionPicker.vue';
import useNotifyStore from '@/stores/useNotifyStore';
import useViewStore from '@/stores/useViewStore';
import { listTexts } from '@/utils/texts';

const props = defineProps({
  section: { type: String, required: true },
  sort: { type: String, required: true },
});

const router = useRouter();
const translate = useI18n();
const $t = translate.t;
const viewStore = useViewStore();
const notificationStore = useNotifyStore();
const items = ref([]);
const loading = ref(true);
const hasMore = ref(false);
const page = ref(0);

async function loadSongs() {
  try {
    loading.value = true;
    const resp = await akordiService.getSongs({
      size: 40,
      page: page.value,
      sort: props.sort,
    });
    if (page.value === 0) {
      items.value = [];
    }
    items.value.push(
      ...resp.data.content.map((song) => ({
        ...song,
        description: song.mainArtist.title,
        clickable: true,
      }))
    );
    hasMore.value = items.value.length < resp.data.totalElements;
  } catch (err) {
    notificationStore.pushError($t(`pages.${props.section}.list.error`));
    throw err;
  } finally {
    loading.value = false;
  }
}

async function loadMore() {
  page.value += 1;
  await loadSongs();
}

onMounted(async () => {
  viewStore.goBack = true;
  await loadSongs();
});

function actionClicked(action, id) {
  if (action === 'click') {
    const item = items.value.find((i) => i.id === +id);
    item.url = item.url.replace(/^\/song\//, '');
    router.push({ name: `${props.section}SongView`, params: { url: item.url } });
  }
}
</script>
<template>
  <SongSectionPicker :current="section" />
  <LxList
    icon="next"
    id="id"
    list-type="2"
    :loading="loading"
    v-model:items="items"
    name-attribute="title"
    description-attribute="description"
    @action-click="actionClicked"
    :show-load-more="hasMore"
    @load-more="loadMore"
    :texts="listTexts()"
  >
  </LxList>
</template>
