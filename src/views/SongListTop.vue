<script setup>
import { computed, inject, onMounted } from 'vue';
import { useHead } from '@vueuse/head';
import { useI18n } from 'vue-i18n';

import SongList from '@/components/SongList.vue';
import { serializeState as inlineJson } from '@/ssr/serializeState';
import useSongListStore from '@/stores/useSongListStore';
import useViewStore from '@/stores/useViewStore';
import { topSongsDescription, topSongsTitle } from '@/utils/listPages';
import siteOrigin from '@/utils/siteOrigin';
import { tagJsonLd } from '@/utils/tagPage';

const $t = useI18n().t;
const store = useSongListStore();
const viewStore = useViewStore();
const origin = siteOrigin(inject('appConfig', null));
const title = computed(() => topSongsTitle($t));
const songs = computed(() => (store.section === 'songListTop' ? store.songs : []));
const description = computed(() =>
  songs.value.length ? topSongsDescription(songs.value, $t) : $t('pages.songListTop.description')
);

// Registered synchronously in setup so the head stays per-request under SSR.
useHead({
  title,
  link: [{ rel: 'canonical', href: `${origin}/top` }],
  meta: [
    { name: 'description', content: description },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
  ],
  script: computed(() =>
    songs.value.length
      ? [
          {
            type: 'application/ld+json',
            key: 'top-jsonld',
            innerHTML: inlineJson(
              tagJsonLd({ url: '/top' }, songs.value, songs.value.length, origin, title.value)
            ),
          },
        ]
      : []
  ),
});

onMounted(() => {
  viewStore.title = title.value;
});
</script>
<template>
  <SongList section="songListTop" />
</template>
