import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => vi.resetModules());

const { authStore, push } = vi.hoisted(() => ({
  authStore: { isAuthorized: false },
  push: vi.fn(),
}));

vi.mock('@akordi/lx-ui', () => ({
  LxButton: { name: 'LxButton', emits: ['click'], template: '<div />' },
  LxTextInput: { name: 'LxTextInput', emits: ['update:modelValue'], template: '<input />' },
  LxTile: { name: 'LxTile', props: ['to'], template: '<div />' },
}));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/utils/songLink', () => ({ default: vi.fn() }));
vi.mock('@/stores/useAuthStore', () => ({ default: () => authStore }));
vi.mock('@/stores/useDashboardStore', () => ({
  default: () => ({ loaded: true, featuredTags: [] }),
}));

import Dashboard from '@/views/Dashboard.vue';

const tiles = (wrapper) =>
  wrapper.findAllComponents({ name: 'LxTile' }).map((tile) => tile.props('to').name);

beforeEach(() => {
  vi.clearAllMocks();
  authStore.isAuthorized = false;
});

describe('Dashboard', () => {
  it('opens the search page with the typed text', async () => {
    const wrapper = mount(Dashboard);
    const input = wrapper.findComponent({ name: 'LxTextInput' });
    await input.vm.$emit('update:modelValue', ' vējiņi ');
    await input.trigger('keydown', { key: 'Enter' });
    expect(push).toHaveBeenCalledExactlyOnceWith({ name: 'songSearch', query: { q: 'vējiņi' } });
  });

  it('opens an empty search page when nothing is typed', () => {
    const wrapper = mount(Dashboard);
    wrapper.findComponent({ name: 'LxButton' }).vm.$emit('click');
    expect(push).toHaveBeenCalledExactlyOnceWith({ name: 'songSearch', query: { q: undefined } });
  });

  it('keeps what was typed before the page became interactive', () => {
    document.body.innerHTML = '<input id="homeSearch" value="vēj" />';
    const wrapper = mount(Dashboard);
    document.body.innerHTML = '';
    wrapper.findComponent({ name: 'LxButton' }).vm.$emit('click');
    expect(push).toHaveBeenCalledExactlyOnceWith({ name: 'songSearch', query: { q: 'vēj' } });
  });

  it('shows six tiles whether or not the visitor is signed in', () => {
    expect(tiles(mount(Dashboard))).toHaveLength(6);
    expect(tiles(mount(Dashboard))).toContain('chordsLibrary');

    authStore.isAuthorized = true;
    expect(tiles(mount(Dashboard))).toHaveLength(6);
    expect(tiles(mount(Dashboard))).toContain('songbook');
  });
});
