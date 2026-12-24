<script setup>
import { LxErrorPage } from '@akordi/lx-ui';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

const { t } = useI18n();
const router = useRouter();

const actionDefinitions = computed(() => [
  { id: 'back', name: t('pages.error.goBack'), icon: 'undo' },
  { id: 'dashboard', name: t('pages.error.goHome'), icon: 'dashboard', kind: 'secondary' },
]);

function action(actionName) {
  if (actionName === 'dashboard') {
    router.push({ name: 'dashboard' });
    return;
  }
  router.go(-1);
}
</script>
<template>
  <LxErrorPage
    kind="403"
    @actionClick="action"
    :action-definitions="actionDefinitions"
  ></LxErrorPage>
</template>
