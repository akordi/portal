<script setup>
import { onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { LxLoader } from '@akordi/lx-ui';
import useAuthStore from '@/stores/useAuthStore';
import useNotifyStore from '@/stores/useNotifyStore';
import { useI18n } from 'vue-i18n';

import useAppStore from '@/stores/useAppStore';

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();
const authStore = useAuthStore();
const notificationStore = useNotifyStore();
const translate = useI18n();
/**
 * @type {Record<string, () => {title: string, description: string}>}
 * @description possible error codes returned by the server: [invalid_callback, invalid_token, server_error, invalid_client, no_session, invalid_rights, blocked, invalid_request
 */
const errCodeMessage = {
  unknown: () => ({
    title: translate.t('pages.auth.errors.unknownTitle'),
    description: translate.t('pages.auth.errors.unknownDescription'),
  }),
  invalid_rights: () => ({
    title: translate.t('pages.auth.errors.invalidRightsTitle'),
    description: translate.t('pages.auth.errors.invalidRightsDescription'),
  }),
  blocked: () => ({
    title: translate.t('pages.auth.errors.blockedTitle'),
    description: translate.t('pages.auth.errors.blockedDescription'),
  }),
  invalid_request: () => ({
    title: translate.t('pages.auth.errors.invalidRequestTitle'),
    description: translate.t('pages.auth.errors.invalidRequestDescription'),
  }),
};

onMounted(async () => {
  if (route.query?.error) {
    const errCode = route.query.error.toString();
    const buildErr = Object.hasOwn(errCodeMessage, errCode)
      ? errCodeMessage[errCode]
      : errCodeMessage.unknown;
    const err = buildErr();
    appStore.setError(err.title); // ToDo: use description too when error page is ready
    return;
  }
  try {
    await authStore.fetchSession();
  } catch (err) {
    // Back from Kratos without a session: do not leave the visitor on the loader.
    router.replace({ name: 'signinError' });
    return;
  }
  if (!authStore.isAuthorized) {
    notificationStore.pushError(translate.t('lx.shell.notifications.unknownState'));
    return;
  }
  const returnPath = await authStore.getReturnPath();
  if (returnPath) {
    await authStore.clearReturnPath();
    router.push(returnPath);
  } else {
    router.push({ name: 'dashboard' });
  }
});
</script>
<template>
  <div class="lx-plate">
    <LxLoader loading size="l" />
    <p class="lx-description">{{ $t('pages.auth.description') }}</p>
  </div>
</template>
