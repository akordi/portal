import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';

import lv from '@/locales/lv.json';
import UserProfile from '@/views/UserProfile.vue';

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/stores/useAuthStore', () => ({
  default: () => ({ session: { given_name: 'Anna', family_name: 'Liepa' }, logout: vi.fn() }),
}));
vi.mock('@/stores/useAccountPreferencesStore', () => ({
  default: () => ({
    preferences: { instrument: 'guitar' },
    loadPreferences: vi.fn().mockResolvedValue(),
    saveInstrument: vi.fn(),
  }),
}));
vi.mock('@/stores/useNotifyStore', () => ({
  default: () => ({ pushError: vi.fn(), pushSuccess: vi.fn() }),
}));
vi.mock('@/stores/useViewStore', () => ({ default: () => ({}) }));
vi.mock('@akordi/lx-ui', () => ({
  LxLoaderView: { props: ['loading'], template: '<div v-if="!loading"><slot /></div>' },
  LxForm: { template: '<section><slot /></section>' },
  LxRow: { props: ['label'], template: '<div class="row">{{ label }}<slot /></div>' },
  LxValuePicker: { template: '<div />' },
}));

async function show(appConfig) {
  const i18n = createI18n({ legacy: false, locale: 'lv', messages: { lv } });
  const wrapper = mount(UserProfile, {
    global: { plugins: [i18n], provide: appConfig ? { appConfig } : {} },
  });
  await flushPromises();
  return wrapper;
}

const LINK = 'a[href="https://mcp.akordi.lv/account"]';

describe('UserProfile: link to connected AI apps', () => {
  it.each([
    ['not set', undefined],
    ['an empty value', { mcpEnabled: '' }],
    ['"false"', { mcpEnabled: 'false' }],
  ])('is hidden with %s', async (_, appConfig) => {
    const wrapper = await show(appConfig);
    expect(wrapper.find(LINK).exists()).toBe(false);
    expect(wrapper.text()).not.toContain(lv.pages.userProfile.connectedApps.label);
    expect(wrapper.findAll('.row').length).toBeGreaterThan(0);
  });

  it('is shown when switched on', async () => {
    const wrapper = await show({ mcpEnabled: 'true' });
    expect(wrapper.find(LINK).exists()).toBe(true);
    expect(wrapper.text()).toContain(lv.pages.userProfile.connectedApps.label);
  });
});
