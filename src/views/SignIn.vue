<script setup>
import useKratosFlow from '@/composables/useKratosFlow';
import { LxForm, LxList, LxLoaderView, LxRow, LxStack, LxTextInput } from '@akordi/lx-ui';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
const { loading, busy, node, value, invalid, providers, submit } = useKratosFlow(
  'login',
  'pages.login'
);

const actions = computed(() => [
  {
    id: 'submit',
    icon: 'next',
    name: t('pages.login.buttons.signIn'),
    kind: 'primary',
    busy: busy.value,
  },
]);

function signIn() {
  submit({ method: 'password', identifier: value('identifier'), password: value('password') });
}
</script>
<template>
  <LxLoaderView :loading="loading">
    <LxStack horizontal-alignment="stretch">
      <LxList
        v-if="providers.length"
        :items="providers"
        @action-click="(_, provider) => submit({ provider })"
      />
      <LxForm
        v-if="node('identifier')"
        id="signin-form"
        :show-header="false"
        :sticky-footer="false"
        :action-definitions="actions"
        @action-click="signIn"
      >
        <LxRow :label="t('pages.login.email')" input-id="username">
          <LxTextInput
            id="username"
            v-model="node('identifier').attributes.value"
            :required="node('identifier').attributes.required"
            autocomplete="username"
            v-bind="invalid('identifier')"
          />
        </LxRow>
        <LxRow v-if="node('password')" :label="t('pages.login.password')" input-id="password">
          <LxTextInput
            id="password"
            v-model="node('password').attributes.value"
            kind="password"
            autocomplete="current-password"
            v-bind="invalid('password')"
            @keyup.enter="signIn"
          />
        </LxRow>
      </LxForm>
    </LxStack>
  </LxLoaderView>
</template>
