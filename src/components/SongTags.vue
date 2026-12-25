<script setup>
import { LxButton } from '@akordi/lx-ui';
import { tagUrlParam } from '@/utils/tagUrl';

defineProps({
  tags: {
    type: Array,
    default: () => [],
  },
});

function tagLink(tag) {
  return {
    name: 'tagView',
    params: { url: tagUrlParam(tag) },
  };
}
</script>
<style scoped>
.song-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-0500);
  margin-bottom: var(--space-1000);
}

@media (max-width: 600px) {
  .song-tags {
    --button-tertiary-icon-size: 1rem;
  }
  .song-tags :deep(.lx-button) {
    height: 2rem;
    min-height: 0;
    padding: 0 var(--space-0750);
    border-width: 1px;
  }
}
</style>
<template>
  <div class="song-tags">
    <LxButton
      v-for="tag in tags"
      :key="tag.id"
      kind="tertiary"
      icon="tag"
      :label="tag.title"
      :href="tagLink(tag)"
    />
  </div>
</template>
