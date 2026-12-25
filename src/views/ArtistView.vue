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
const artistId = computed(() => akordiService.parseUrl(artistUrlParam.value));
const viewStore = useViewStore();
const notificationStore = useNotifyStore();
const artistStore = useArtistStore();
// Set when the server prefetched this artist; otherwise loaded on mount.
const artist = computed(() => artistStore.artistFor(artistUrlParam.value));
const loading = ref(!artist.value);
// Below this many visits a week the "most popular" order is mostly noise.
const POPULAR_MIN_WEEKLY_VISITS = 5;
// The artist's own name under every row only repeats the page title; other
// performers (songs this artist wrote for someone else) are still shown.
const toItem = (song) => ({
  id: String(song.id),
  title: song.title,
  description: song.artist === artist.value?.title ? '' : song.artist,
  href: songLink(song),
});
// Stand-in for artists without a photo, so every artist page has the same header.
const monogram = computed(() =>
  (artist.value?.title || '')
    .split(/[\s/]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('')
);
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

let loadGeneration = 0;
async function loadArtist() {
  loadGeneration += 1;
  const request = loadGeneration;
  const id = artistId.value;
  const isCurrent = () => request === loadGeneration && id === artistId.value;
  loading.value = true;
  try {
    const loaded = await artistStore.load(artistUrlParam.value);
    if (!isCurrent()) return;
    // Server-side a mismatched slug is a 301; this covers in-app navigation.
    if (loaded.url !== pagePath.value) {
      router.replace({
        name: 'akordiArtistView',
        params: { url: loaded.url.replace(/^\/band\//, '') },
      });
    }
    viewStore.title = loaded.title;
  } catch {
    if (isCurrent()) notificationStore.pushError('Failed to load songs');
  } finally {
    if (isCurrent()) loading.value = false;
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
  artistId,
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
        <img :src="artist.imageUrl" :alt="artist.title" width="200" height="150" decoding="async" />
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
      <div v-else class="artist-photo artist-monogram" aria-hidden="true">{{ monogram }}</div>
      <p class="artist-stat">
        <strong>{{ artistStore.songs.length }}</strong>
        <span>{{ $t('pages.artistView.songCountLabel', artistStore.songs.length) }}</span>
      </p>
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
  display: grid;
  grid-template-columns: 12.5rem minmax(0, 48rem);
  gap: 1.5rem;
  align-items: center;
  padding: 1rem;
  border-radius: 0.5rem;
  background: var(--color-region);
}
.artist-photo {
  margin: 0;
}
.artist-photo img,
.artist-monogram {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  border-radius: 0.375rem;
}
.artist-photo img {
  height: auto;
  object-fit: cover;
  object-position: 50% 30%;
}
.artist-monogram {
  display: grid;
  place-items: center;
  font-size: 3.5rem;
  font-weight: 300;
  letter-spacing: 0.06em;
  color: var(--color-brand);
  background:
    radial-gradient(
      circle at 30% 25%,
      color-mix(in srgb, var(--color-brand) 28%, transparent),
      transparent 70%
    ),
    color-mix(in srgb, var(--color-brand) 10%, var(--color-region));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-brand) 25%, transparent);
}
.artist-photo figcaption {
  margin-top: var(--space-0500);
  font-size: 0.75rem;
  line-height: 1.3;
  color: var(--color-label);
}
.artist-photo figcaption a,
.artist-photo figcaption span {
  white-space: nowrap;
}
.artist-photo figcaption a {
  color: inherit;
  text-decoration: underline;
  text-decoration-color: color-mix(in srgb, currentColor 40%, transparent);
  text-underline-offset: 2px;
}
.artist-stat {
  display: grid;
  gap: 0.25rem;
  margin: 0;
}
.artist-stat strong {
  font-size: 3rem;
  font-weight: 300;
  line-height: 1;
  color: var(--color-brand);
}
.artist-stat span {
  font-size: 1rem;
  color: var(--color-label);
}
@media (max-width: 600px) {
  .artist-head {
    grid-template-columns: 7.5rem minmax(0, 1fr);
    gap: 1rem;
    padding: 0.75rem;
    align-items: start;
  }
  .artist-monogram {
    font-size: 2rem;
  }
  .artist-stat strong {
    font-size: 2.25rem;
  }
  .artist-stat span {
    font-size: 0.875rem;
  }
}
.artist-section {
  margin-top: var(--space-2500);
}
.artist-section h2 {
  margin-bottom: 0.5rem;
}
</style>
