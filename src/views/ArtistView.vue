<script setup>
import { LxList, LxLoader } from '@akordi/lx-ui';
import { computed, inject, onMounted, ref, watch } from 'vue';

import { useRoute, useRouter } from 'vue-router';

import akordiService from '@/services/akordiService';
import useArtistStore from '@/stores/useArtistStore';
import useNotifyStore from '@/stores/useNotifyStore';
import useViewStore from '@/stores/useViewStore';
import { serializeState as inlineJson } from '@/ssr/serializeState';
import {
  artistDocumentTitle,
  artistIntro,
  artistJsonLd,
  artistMetaDescription,
  popularSongs,
  POPULAR_COUNT,
} from '@/utils/artistPage';
import siteOrigin from '@/utils/siteOrigin';
import songLink from '@/utils/songLink';
import { useHead } from '@vueuse/head';
import { useI18n } from 'vue-i18n';
import { listTexts } from '@/utils/texts';

const router = useRouter();
const route = useRoute();
const origin = siteOrigin(inject('appConfig', null));
const artistUrlParam = computed(() => route.params.url);
const viewStore = useViewStore();
const notificationStore = useNotifyStore();
const artistStore = useArtistStore();
// Set when the server prefetched this artist; otherwise loaded on mount.
const artist = computed(() => artistStore.artistFor(artistUrlParam.value));
const loading = ref(!artist.value);
// Below this many visits a week the "most popular" order is mostly noise.
const POPULAR_MIN_WEEKLY_VISITS = 5;
const toItem = (song) => ({
  id: String(song.id),
  title: song.title,
  description: song.artist,
  href: songLink(song),
});
const items = computed(() => artistStore.songs.map(toItem));
// Only worth a separate list when it doesn't just repeat the whole catalogue.
const popular = computed(() =>
  artistStore.songs.length > POPULAR_COUNT
    ? popularSongs(artistStore.songs, POPULAR_MIN_WEEKLY_VISITS)
    : []
);
const popularItems = computed(() => popular.value.map(toItem));
const translate = useI18n();
const $t = translate.t;
const intro = computed(() =>
  artist.value ? artistIntro(artist.value, artistStore.songs, popular.value, $t) : ''
);

// Registered synchronously in setup so the head stays per-request under SSR.
const pagePath = computed(() => `/band/${artistUrlParam.value}`);
const canonicalUrl = computed(() => `${origin}${pagePath.value}`);
const pageTitle = computed(() =>
  artist.value ? artistDocumentTitle(artist.value, $t) : undefined
);
const metaDescription = computed(() =>
  artist.value ? artistMetaDescription(artistStore.songs, popular.value, $t) : ''
);
// Until the artist has loaded (or if it failed to), leave every value
// undefined/empty — unhead skips undefined inputs, so App.vue's generic route
// title/description stay in effect instead of a missing or blank <title>.
useHead({
  title: pageTitle,
  link: computed(() => (artist.value ? [{ rel: 'canonical', href: canonicalUrl.value }] : [])),
  meta: computed(() =>
    artist.value
      ? [
          { name: 'description', content: metaDescription.value },
          { property: 'og:title', content: pageTitle.value },
          { property: 'og:description', content: metaDescription.value },
          { property: 'og:url', content: canonicalUrl.value },
          {
            name: 'robots',
            content: artist.value.indexable === false ? 'noindex,follow' : 'index,follow',
          },
        ]
      : []
  ),
  script: computed(() =>
    artist.value
      ? [
          {
            type: 'application/ld+json',
            key: 'artist-jsonld',
            // Titles are user content; escaped for an inline <script>.
            innerHTML: inlineJson(
              artistJsonLd(artist.value, artistStore.songs, popular.value, origin)
            ),
          },
        ]
      : []
  ),
});

async function loadArtist() {
  loading.value = true;
  try {
    const loaded = await artistStore.load(artistUrlParam.value);
    // Server-side a mismatched slug is a 301; this covers in-app navigation.
    if (loaded.url !== pagePath.value) {
      router.replace({
        name: 'akordiArtistView',
        params: { url: loaded.url.replace(/^\/band\//, '') },
      });
    }
    viewStore.title = loaded.title;
  } catch {
    notificationStore.pushError('Failed to load songs');
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  viewStore.goBack = true;
  if (artist.value) {
    viewStore.title = artist.value.title;
  } else {
    await loadArtist();
  }
});

// Same view, different artist (e.g. picked from the header search).
watch(
  () => akordiService.parseUrl(artistUrlParam.value),
  async (id, previousId) => {
    if (id !== previousId) await loadArtist();
  },
  { flush: 'post' }
);
</script>
<template>
  <LxLoader :loading="loading" />
  <div v-if="artist" class="artist-page">
    <div class="artist-head">
      <figure v-if="artist.imageUrl" class="artist-photo">
        <img :src="artist.imageUrl" :alt="artist.title" width="240" height="240" decoding="async" />
        <figcaption>
          <a :href="artist.imageSourceUrl" target="_blank" rel="noopener">{{
            $t('pages.artistView.photoCredit', { author: artist.imageAuthor })
          }}</a>,
          <a
            v-if="artist.imageLicenseUrl"
            :href="artist.imageLicenseUrl"
            target="_blank"
            rel="noopener license"
            >{{ artist.imageLicense }}</a
          >
          <span v-else>{{ artist.imageLicense }}</span>
        </figcaption>
      </figure>
      <p class="artist-intro">{{ intro }}</p>
    </div>

    <section v-if="popularItems.length" class="artist-section">
      <h2>{{ $t('pages.artistView.popularHeading') }}</h2>
      <LxList
        id="artistPopularSongs"
        icon="next"
        list-type="2"
        :items="popularItems"
        name-attribute="title"
        description-attribute="description"
        :texts="listTexts()"
      />
    </section>

    <section class="artist-section">
      <h2 v-if="popularItems.length">{{ $t('pages.artistView.allHeading') }}</h2>
      <LxList
        id="artistSongs"
        icon="next"
        list-type="2"
        :items="items"
        name-attribute="title"
        description-attribute="description"
        :texts="listTexts()"
      />
    </section>
  </div>
</template>

<style scoped>
.artist-head {
  display: flex;
  gap: 1.25rem;
  align-items: flex-start;
}
.artist-photo {
  flex: 0 0 auto;
  margin: 0;
}
.artist-photo img {
  display: block;
  width: 240px;
  height: 240px;
  object-fit: cover;
  border-radius: 4px;
}
.artist-photo figcaption {
  max-width: 240px;
  margin-top: 0.25rem;
  font-size: 0.75rem;
  color: var(--color-label, inherit);
}
.artist-photo figcaption a {
  color: inherit;
}
@media (max-width: 600px) {
  .artist-head {
    flex-direction: column;
  }
  .artist-photo img {
    width: 160px;
    height: 160px;
  }
}
.artist-intro {
  max-width: 48rem;
}
.artist-section {
  margin-top: 1.5rem;
}
.artist-section h2 {
  margin-bottom: 0.5rem;
}
</style>
