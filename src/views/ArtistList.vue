<script setup>
import { LxList } from '@akordi/lx-ui';
import { computed, inject, onMounted, ref, watch } from 'vue';
import { useHead } from '@vueuse/head';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';

import useArtistListStore from '@/stores/useArtistListStore';
import useNotifyStore from '@/stores/useNotifyStore';
import useViewStore from '@/stores/useViewStore';
import {
  artistListDescription,
  artistListTitle,
  DEFAULT_LETTER,
  letterFromRoute,
  letterLink,
} from '@/utils/listPages';
import siteOrigin from '@/utils/siteOrigin';
import { listTexts } from '@/utils/texts';

const route = useRoute();
const router = useRouter();
const $t = useI18n().t;
const viewStore = useViewStore();
const notificationStore = useNotifyStore();
const store = useArtistListStore();
const origin = siteOrigin(inject('appConfig', null));

const letter = computed(() => letterFromRoute(route));
// Set when the server prefetched this letter; otherwise loaded on mount.
const loaded = computed(() => store.letter === letter.value);
const loading = ref(!loaded.value);
const hasMore = computed(() => loaded.value && store.artists.length < store.total);
const items = computed(() =>
  loaded.value
    ? store.artists.map((artist) => ({
        id: String(artist.id),
        title: `${artist.title} (${artist.songCount})`,
        href: {
          name: 'akordiArtistView',
          params: { url: artist.url.replace(/^\/band\//, '') },
        },
      }))
    : []
);

// Registered synchronously in setup so the head stays per-request under SSR.
const pageTitle = computed(() =>
  artistListTitle(letter.value, letter.value === DEFAULT_LETTER, $t)
);
const description = computed(() =>
  items.value.length
    ? artistListDescription(store.artists, $t)
    : $t('pages.akordiArtistLetter.description')
);
useHead({
  title: pageTitle,
  link: computed(() => [
    { rel: 'canonical', href: `${origin}${router.resolve(letterLink(letter.value)).path}` },
  ]),
  meta: computed(() => [
    { name: 'description', content: description.value },
    { property: 'og:title', content: pageTitle.value },
    { property: 'og:description', content: description.value },
    ...(loaded.value && !items.value.length ? [{ name: 'robots', content: 'noindex,follow' }] : []),
  ]),
});

async function load(request) {
  const requested = letter.value;
  loading.value = true;
  try {
    await request();
  } catch (err) {
    if (requested === letter.value) {
      notificationStore.pushError($t('pages.akordiArtistLetter.search.error'));
    }
    throw err;
  } finally {
    if (requested === letter.value) loading.value = false;
  }
}

watch(letter, (value) => load(() => store.load(value)), { flush: 'post' });

onMounted(async () => {
  viewStore.goBack = true;
  if (!loaded.value) await load(() => store.load(letter.value));
});
</script>
<template>
  <nav
    v-if="store.letters.length"
    class="artist-letters"
    :aria-label="$t('pages.akordiArtistLetter.title')"
  >
    <router-link
      v-for="value in store.letters"
      :key="value"
      :to="letterLink(value)"
      class="artist-letter"
      :aria-current="value === letter ? 'page' : undefined"
      >{{ value.toUpperCase() }}</router-link
    >
  </nav>
  <!-- After the letters: their height varies by site and would push the list down -->
  <LxList
    v-if="store.letters.length || !loading"
    id="artistList"
    icon="next"
    list-type="2"
    :loading="loading"
    :items="items"
    name-attribute="title"
    :show-load-more="hasMore"
    @load-more="load(store.loadMore)"
    :texts="listTexts()"
  >
  </LxList>
</template>

<style scoped>
.artist-letters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1.5rem;
}
.artist-letter {
  display: grid;
  place-items: center;
  min-width: 2.75rem;
  height: 2.75rem;
  padding: 0 0.5rem;
  color: inherit;
  text-decoration: none;
  background: var(--color-region);
  border: 1px solid transparent;
}
.artist-letter:hover {
  border-color: var(--color-brand);
}
.artist-letter[aria-current='page'] {
  font-weight: 600;
  color: var(--color-region, #fff);
  background: var(--color-brand);
}
</style>
