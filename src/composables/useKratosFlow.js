import { Configuration, FrontendApi } from '@ory/client';
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import useAuthStore from '@/stores/useAuthStore';
import useNotifyStore from '@/stores/useNotifyStore';
import useViewStore from '@/stores/useViewStore';

// Kratos calls by flow type: [read an existing flow, start a new one].
const CALLS = {
  login: ['getLoginFlow', 'createBrowserLoginFlow'],
  registration: ['getRegistrationFlow', 'createBrowserRegistrationFlow'],
  recovery: ['getRecoveryFlow', 'createBrowserRecoveryFlow'],
  verification: ['getVerificationFlow', 'createBrowserVerificationFlow'],
  settings: ['getSettingsFlow', 'createBrowserSettingsFlow'],
};
const PUSH = { success: 'pushSuccess', info: 'pushInfo', warning: 'pushWarning' };
// Kratos answers of a flow that is gone: start a new one instead of an error page.
const GONE = new Set([403, 404, 410]);
// Flows that end at the sign-in once their challenge is passed.
const ENDS_AT_SIGN_IN = new Set(['recovery', 'verification']);
// Sign-in providers that have an icon of their own.
const BRANDS = new Set(['google']);

/**
 * One Kratos self-service flow: loads it, exposes its nodes, sends it back.
 *
 * @param {keyof CALLS} type
 * @param {string} texts locale section of the page; Kratos messages are under `errors`, by id
 */
export default function useKratosFlow(type, texts) {
  const { t, te } = useI18n();
  const route = useRoute();
  const router = useRouter();
  const notify = useNotifyStore();
  // No window when rendered on the server. The Ory client adds the slash itself.
  const { authUrl = '' } = globalThis.window?.config ?? {};
  const ory = new FrontendApi(
    new Configuration({
      basePath: authUrl.endsWith('/') ? authUrl.slice(0, -1) : authUrl,
      // Ensures we send cookies in the CORS requests.
      baseOptions: { withCredentials: true },
    })
  );
  const [read, start] = CALLS[type];

  const flow = ref();
  const loading = ref(true);
  const busy = ref(false);

  const nodes = (group) => flow.value?.ui.nodes.filter((n) => n.group === group) ?? [];
  const node = (name) => flow.value?.ui.nodes.find((n) => n.attributes.name === name);
  const value = (name) => node(name)?.attributes.value;
  const text = ({ id, text: fallback }) =>
    te(`${texts}.errors.${id}`) ? t(`${texts}.errors.${id}`) : fallback;
  /** Props that show the first Kratos message of a field next to it. */
  const invalid = (name) => {
    const [message] = node(name)?.messages ?? [];
    return { invalid: !!message, invalidationMessage: message ? text(message) : '' };
  };
  /** The sign-in providers of the flow, as items of a list. */
  const providers = computed(() =>
    nodes('oidc')
      .filter((n) => n.attributes.name === 'provider')
      .map(({ attributes: { value: id } }) => ({
        id,
        name: t(`${texts}.options.${id}.name`),
        description: t(`${texts}.options.${id}.description`),
        clickable: true,
        ...(BRANDS.has(id) ? { iconSet: 'brand', icon: id } : { icon: 'next' }),
      }))
  );

  async function load(id = route.query.flow, returnTo = undefined) {
    let data;
    try {
      ({ data } = id ? await ory[read]({ id }) : await ory[start]({ returnTo }));
    } catch (err) {
      const { status, data: answer } = err.response ?? {};
      if (id && GONE.has(status)) {
        // A new flow, bound for where the gone one was.
        await load(null, answer?.error?.details?.return_to);
      } else if (answer?.error?.id === 'session_already_available') {
        await router.replace({ name: 'dashboard' });
      } else {
        await router.replace({ name: 'signinError' });
      }
      return;
    }
    if (!id) await router.replace({ query: { ...route.query, flow: data.id } });
    flow.value = data;
    data.ui.messages?.forEach((m) => notify[PUSH[m.type] ?? 'pushError'](text(m)));
    if (ENDS_AT_SIGN_IN.has(type) && data.state === 'passed_challenge') {
      await router.replace({ name: 'signin' });
      return;
    }
    loading.value = false;
  }

  /** Sends the fields to Kratos as a plain form, so that Kratos answers with a redirect. */
  function submit(fields) {
    if (busy.value) return;
    busy.value = true;
    const form = document.createElement('form');
    form.method = flow.value.ui.method;
    form.action = flow.value.ui.action;
    Object.entries({ ...fields, csrf_token: value('csrf_token') }).forEach(([name, v]) => {
      if (v === undefined || v === null) return;
      form.append(
        Object.assign(document.createElement('input'), { type: 'hidden', name, value: v })
      );
    });
    document.body.append(form);
    form.submit();
  }

  onMounted(async () => {
    const view = useViewStore();
    const auth = useAuthStore();
    view.showBack();
    // Signed-out visitors see these pages without the menu. Who is signed in may
    // become known only after the page has opened. Created before the first
    // await, so that it ends with the view.
    watch(
      () => auth.isAuthorized,
      (signedIn) => {
        if (signedIn) view.showNavBar();
        else view.hideNavBar();
      },
      { immediate: true }
    );
    await load();
  });

  return { loading, busy, node, nodes, value, invalid, providers, submit };
}
