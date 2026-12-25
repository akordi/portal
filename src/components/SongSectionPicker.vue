<script setup>
import { LxValuePicker } from '@akordi/lx-ui';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

defineProps({ current: { type: String, required: true } });

const $t = useI18n().t;
const router = useRouter();
const routeNames = ['songSearch', 'songListNew', 'songListTop'];
</script>
<template>
  <LxValuePicker
    variant="tags"
    :model-value="current"
    :items="routeNames.map((name) => ({ id: name, name: $t(`pages.${name}.title`) }))"
    @update:model-value="(name) => router.push({ name })"
  />
  <div class="lx-divider"></div>
</template>
