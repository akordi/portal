<script setup>
import { LxButton, LxTextInput, LxTile } from '@akordi/lx-ui';
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import useAuthStore from '@/stores/useAuthStore';
import useDashboardStore from '@/stores/useDashboardStore';
import songLink from '@/utils/songLink';
import { tagUrlParam } from '@/utils/tagUrl';
import { useI18n } from 'vue-i18n';

const authStore = useAuthStore();
const dashboardStore = useDashboardStore();
const $t = useI18n().t;
const router = useRouter();
const searchString = ref('');

function openSearch() {
  router.push({ name: 'songSearch', query: { q: searchString.value.trim() || undefined } });
}

function featuredHeading(tag) {
  return tag.pageTitle || tag.title.charAt(0).toUpperCase() + tag.title.slice(1);
}

// The server prefetches the featured tags (see ssr/prefetch.js); load them here
// only when that didn't happen, e.g. when the visitor arrived on another page.
onMounted(() => {
  if (!dashboardStore.loaded) {
    dashboardStore.load();
  }
});
</script>

<template>
  <div class="dashboard-page">
    <div class="home-search" role="search">
      <LxTextInput
        id="homeSearch"
        v-model="searchString"
        :placeholder="$t('lx.shell.globalSearch.placeholder')"
        @keydown.enter="openSearch"
      />
      <LxButton
        kind="primary"
        variant="icon-only"
        icon="search"
        :label="$t('lx.shell.globalSearch.open')"
        @click="openSearch"
      />
    </div>
    <div v-if="dashboardStore.featuredTags.length" class="featured-tags">
      <section
        v-for="tag in dashboardStore.featuredTags"
        :key="tag.id"
        class="featured-tag"
        :aria-labelledby="`featured-tag-${tag.id}`"
      >
        <h2 :id="`featured-tag-${tag.id}`" class="featured-tag-heading">
          <router-link :to="{ name: 'tagView', params: { url: tagUrlParam(tag) } }">
            {{ featuredHeading(tag) }}
          </router-link>
        </h2>
        <span v-if="tag.featuredText">{{ tag.featuredText }}</span>
        <p v-if="tag.topSongs?.length" class="featured-tag-songs">
          <span class="lx-secondary">{{ $t('pages.dashboard.featuredSongs') }}</span>
          <template v-for="(song, i) in tag.topSongs" :key="song.id">
            <router-link :to="songLink(song)">{{ song.title }}</router-link><template
              v-if="i < tag.topSongs.length - 1"
              >,
            </template>
          </template>
        </p>
        <router-link
          class="featured-tag-link"
          :to="{ name: 'tagView', params: { url: tagUrlParam(tag) } }"
        >
          {{ $t('pages.dashboard.featuredLink') }} <span aria-hidden="true">→</span>
        </router-link>
      </section>
    </div>
    <div class="lx-dashboard">
      <LxTile
        icon="time"
        :label="$t('pages.songListNew.title')"
        :description="$t('pages.songListNew.description')"
        :to="{ name: 'songListNew' }"
      />
      <LxTile
        icon="star"
        :label="$t('pages.songListTop.title')"
        :description="$t('pages.songListTop.description')"
        :to="{ name: 'songListTop' }"
      />
      <LxTile
        icon="users"
        :label="$t('pages.akordiArtistLetter.title')"
        :description="$t('pages.akordiArtistLetter.description')"
        :to="{ name: 'akordiArtistLetter', params: { letter: '0' } }"
      />
      <LxTile
        v-if="authStore.isAuthorized"
        icon="list-bulleted"
        :label="$t('pages.songbook.title')"
        :description="$t('pages.songbook.description')"
        :to="{ name: 'songbook' }"
      />
      <LxTile
        icon="tag"
        :label="$t('pages.tagList.title')"
        :description="$t('pages.tagList.description')"
        :to="{ name: 'tagList' }"
      />
      <LxTile
        icon="add-item"
        :label="$t('pages.songNew.title')"
        :description="$t('pages.songNew.description')"
        :to="{ name: 'songNew' }"
      />
      <LxTile
        v-if="!authStore.isAuthorized"
        icon="list-bulleted"
        :label="$t('pages.chordsLibrary.title')"
        :description="$t('pages.chordsLibrary.description')"
        :to="{ name: 'chordsLibrary' }"
      />
    </div>
    <p class="lx-description">
      {{ $t('pages.dashboard.disclaimer') }}
    </p>
  </div>
</template>

<style scoped>
.dashboard-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-2000);
}
.home-search {
  display: flex;
  gap: var(--space-0500);
  max-width: 45rem;
}
.home-search > :first-child {
  flex: 1;
}
.home-search :deep(.lx-button) {
  height: 2.5rem;
  min-height: 0;
}
@media (min-width: 1201px) {
  .lx-dashboard {
    grid-template-columns: repeat(3, 1fr);
  }
}
.featured-tags {
  display: grid;
  gap: var(--space-1000);
}
.featured-tag {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-0500);
  padding: var(--space-1500);
  border-left: 4px solid var(--color-brand, currentColor);
  background: var(--color-region, transparent);
}
.featured-tag-heading {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
}
.featured-tag-heading a {
  color: inherit;
  font-size: inherit;
  font-weight: inherit;
  text-decoration: none;
}
.featured-tag-heading a:hover,
.featured-tag-heading a:focus-visible {
  text-decoration: underline;
}
.featured-tag-songs {
  margin: 0;
}
.featured-tag-songs .lx-secondary {
  margin-right: 0.25rem;
}
.featured-tag-link {
  color: var(--color-interactive-background, inherit);
  font-weight: 600;
}
</style>
