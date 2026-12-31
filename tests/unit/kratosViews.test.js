import { flushPromises, mount } from '@vue/test-utils';
import { FrontendApi } from '@ory/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import { createMemoryHistory, createRouter } from 'vue-router';

import lv from '@/locales/lv.json';

const { auth, notify, view } = await vi.hoisted(async () => {
  const { reactive } = await import('vue');
  window.config = { ...window.config, authUrl: 'https://id.test/' };
  return {
    auth: reactive({ isAuthorized: false }),
    notify: { pushError: vi.fn(), pushSuccess: vi.fn(), pushInfo: vi.fn(), pushWarning: vi.fn() },
    view: { showBack: vi.fn(), showNavBar: vi.fn(), hideNavBar: vi.fn() },
  };
});
vi.mock('@/stores/useAuthStore', () => ({ default: () => auth }));
vi.mock('@/stores/useNotifyStore', () => ({ default: () => notify }));
vi.mock('@/stores/useViewStore', () => ({ default: () => view }));
vi.mock('@akordi/lx-ui', () => ({
  LxLoaderView: { props: ['loading'], template: '<div v-if="!loading"><slot /></div>' },
  LxStack: { template: '<div><slot /></div>' },
  LxRow: { template: '<div><slot /></div>' },
  LxForm: {
    props: ['id', 'actionDefinitions'],
    emits: ['actionClick'],
    template: `<section :id="id"><slot />
      <button v-for="a in actionDefinitions" :key="a.id" :id="a.id" :disabled="a.busy"
        @click="$emit('actionClick', a.id)" /></section>`,
  },
  LxList: {
    props: ['items'],
    emits: ['actionClick'],
    template: `<ul><li v-for="i in items" :key="i.id" :id="i.id"
      @click="$emit('actionClick', 'click', i.id)">{{ i.name }}</li></ul>`,
  },
  LxTextInput: {
    props: ['id', 'modelValue', 'invalid', 'invalidationMessage', 'autocomplete'],
    emits: ['update:modelValue'],
    template: `<label><input :id="id" :value="modelValue" :autocomplete="autocomplete"
      @input="$emit('update:modelValue', $event.target.value)" />
      <em v-if="invalid">{{ invalidationMessage }}</em></label>`,
  },
}));

import SignIn from '@/views/SignIn.vue';

const node = (group, name, value, extra = {}) => ({
  group,
  attributes: { name, value, type: 'text', ...extra },
  messages: [],
});
const csrf = node('default', 'csrf_token', 'csrf-1', { type: 'hidden' });
const NODES = [
  csrf,
  node('default', 'identifier', 'anna@example.com'),
  node('password', 'password', 'secret', { type: 'password' }),
];
const flowOf = (id, nodes = NODES, messages = undefined) => ({
  data: { id, ui: { action: 'https://id.test/submit', method: 'POST', nodes, messages } },
});
const translated = lv.pages.login.errors['4000002'];

let wrapper;
let router;
let submitted;
let read;
let start;

// Opens the sign-in on what Kratos answers when the flow is read.
async function open({ query = '?flow=f1', answer = flowOf('f1') } = {}) {
  if (answer instanceof Promise) read.mockReturnValue(answer);
  else read.mockResolvedValue(answer);
  const page = { render: () => null };
  router = createRouter({
    history: createMemoryHistory(),
    routes: ['signin', 'signinError', 'dashboard'].map((name) => ({
      path: `/${name}`,
      name,
      component: page,
    })),
  });
  await router.push(`/signin${query}`);
  wrapper = mount(SignIn, {
    global: {
      plugins: [router, createI18n({ legacy: false, locale: 'lv', messages: { lv } })],
    },
  });
  await flushPromises();
}
const refused = (response) => Promise.reject(Object.assign(new Error('refused'), { response }));
const here = () => router.currentRoute.value;

beforeEach(() => {
  vi.clearAllMocks();
  auth.isAuthorized = false;
  submitted = [];
  read = vi.spyOn(FrontendApi.prototype, 'getLoginFlow');
  start = vi.spyOn(FrontendApi.prototype, 'createBrowserLoginFlow');
  start.mockResolvedValue(flowOf('f2'));
  vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function submit() {
    expect(this.getAttribute('action')).toBe('https://id.test/submit');
    expect(this.method).toBe('post');
    submitted.push(Object.fromEntries(new FormData(this)));
  });
});

afterEach(() => {
  wrapper?.unmount();
  vi.restoreAllMocks();
});

describe('loading the flow', () => {
  it('reads the flow of the address', async () => {
    await open();
    expect(read).toHaveBeenCalledExactlyOnceWith({ id: 'f1' });
    expect(start).not.toHaveBeenCalled();
    expect(wrapper.find('#signin-form').exists()).toBe(true);
  });

  it('starts a flow and puts it in the address when there is none', async () => {
    await open({ query: '' });
    expect(read).not.toHaveBeenCalled();
    expect(here().fullPath).toBe('/signin?flow=f2');
    expect(wrapper.find('#signin-form').exists()).toBe(true);
  });

  it.each([403, 404, 410])('starts a new flow when Kratos answers %i', async (status) => {
    await open({ answer: refused({ status }) });
    expect(start).toHaveBeenCalledOnce();
    expect(here().fullPath).toBe('/signin?flow=f2');
  });

  it('starts the new flow for where the gone one was bound', async () => {
    const gone = { error: { details: { return_to: 'https://admin.test/auth-done' } } };
    await open({ answer: refused({ status: 410, data: gone }) });
    expect(start).toHaveBeenCalledExactlyOnceWith({ returnTo: 'https://admin.test/auth-done' });
  });

  it('gives up when the new flow cannot be started either', async () => {
    start.mockReturnValue(refused({ status: 410 }));
    await open({ answer: refused({ status: 410 }) });
    expect(start).toHaveBeenCalledOnce();
    expect(here().name).toBe('signinError');
  });

  it('leads to the error page on any other failure', async () => {
    await open({ answer: refused({ status: 500 }) });
    expect(start).not.toHaveBeenCalled();
    expect(here().name).toBe('signinError');
  });

  it('leads a signed-in visitor to the dashboard', async () => {
    start.mockReturnValue(refused({ data: { error: { id: 'session_already_available' } } }));
    await open({ query: '' });
    expect(here().name).toBe('dashboard');
  });

  it.each([
    [true, 'showNavBar'],
    [false, 'hideNavBar'],
  ])('signed in: %s calls %s', async (signedIn, expected) => {
    auth.isAuthorized = signedIn;
    await open();
    expect(view.showNavBar).toHaveBeenCalledTimes(expected === 'showNavBar' ? 1 : 0);
    expect(view.hideNavBar).toHaveBeenCalledTimes(expected === 'hideNavBar' ? 1 : 0);
  });

  it('shows the menu once the visitor turns out to be signed in', async () => {
    await open();
    expect(view.showNavBar).not.toHaveBeenCalled();
    auth.isAuthorized = true;
    await flushPromises();
    expect(view.showNavBar).toHaveBeenCalledOnce();
  });
});

describe('messages from Kratos', () => {
  it.each([
    ['error', 'pushError'],
    ['success', 'pushSuccess'],
    ['info', 'pushInfo'],
    ['warning', 'pushWarning'],
    ['something new', 'pushError'],
  ])('shows a message of type "%s" with %s, translated by its id', async (type, push) => {
    await open({ answer: flowOf('f1', NODES, [{ id: 4000002, type, text: 'from Kratos' }]) });
    expect(notify[push]).toHaveBeenCalledExactlyOnceWith(translated);
  });

  it('shows the text from Kratos when there is no translation', async () => {
    await open({ answer: flowOf('f1', NODES, [{ id: 1, type: 'error', text: 'from Kratos' }]) });
    expect(notify.pushError).toHaveBeenCalledExactlyOnceWith('from Kratos');
  });

  it('shows the message of a field next to it', async () => {
    const nodes = NODES.map((n) =>
      n.attributes.name === 'identifier' ? { ...n, messages: [{ id: 4000002, text: 'x' }] } : n
    );
    await open({ answer: flowOf('f1', nodes) });
    expect(wrapper.findAll('em').map((em) => em.text())).toEqual([translated]);
  });
});

describe('what is sent to Kratos', () => {
  it('sends the typed e-mail and password once', async () => {
    await open();
    await wrapper.find('#username').setValue('peter@example.com');
    await wrapper.find('#password').setValue('typed');
    await wrapper.find('#submit').trigger('click');
    expect(submitted).toEqual([
      {
        method: 'password',
        identifier: 'peter@example.com',
        password: 'typed',
        csrf_token: 'csrf-1',
      },
    ]);
    expect(wrapper.find('#submit').attributes('disabled')).toBeDefined();
  });

  it('sends on Enter in the password', async () => {
    await open();
    await wrapper.find('#password').trigger('keyup.enter');
    expect(submitted).toHaveLength(1);
  });

  it('sends once when Enter is pressed again while sending', async () => {
    await open();
    await wrapper.find('#password').trigger('keyup.enter');
    await wrapper.find('#password').trigger('keyup.enter');
    expect(submitted).toHaveLength(1);
  });

  it('offers only the providers when Kratos has no password sign-in', async () => {
    await open({
      answer: flowOf('f1', [csrf, node('oidc', 'provider', 'google', { type: 'submit' })]),
    });
    expect(wrapper.find('#signin-form').exists()).toBe(false);
    await wrapper.find('#google').trigger('click');
    expect(submitted).toEqual([{ provider: 'google', csrf_token: 'csrf-1' }]);
  });

  it('sends the chosen provider', async () => {
    await open({
      answer: flowOf('f1', [...NODES, node('oidc', 'provider', 'google', { type: 'submit' })]),
    });
    expect(wrapper.find('#google').text()).toBe(lv.pages.login.options.google.name);
    await wrapper.find('#google').trigger('click');
    expect(submitted).toEqual([{ provider: 'google', csrf_token: 'csrf-1' }]);
  });

  it('lets password managers fill the fields', async () => {
    await open();
    expect(wrapper.find('#username').attributes('autocomplete')).toBe('username');
    expect(wrapper.find('#password').attributes('autocomplete')).toBe('current-password');
  });
});
