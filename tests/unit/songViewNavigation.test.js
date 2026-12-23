import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick, reactive } from 'vue';
import { createPinia, setActivePinia } from 'pinia';

vi.hoisted(() => vi.resetModules());

const mocks = vi.hoisted(() => ({
  route: null,
  replace: vi.fn(),
  pushError: vi.fn(),
  getSong: vi.fn(),
  getArtist: vi.fn(),
  getTag: vi.fn(),
  getSongPreferences: vi.fn(),
  removeSong: vi.fn(),
}));

vi.mock('@akordi/lx-ui', () => {
  const slots = '<div><slot name="footer" /><slot name="leftArea" /><slot /></div>';
  const stub = (name) => ({ name, template: slots });
  return {
    LxButton: {
      name: 'LxButton',
      props: ['label'],
      emits: ['click'],
      template: '<button @click="$emit(\'click\')" />',
    },
    LxCheckbox: {
      name: 'LxCheckbox',
      props: ['id', 'modelValue'],
      emits: ['update:modelValue'],
      template: '<div />',
    },
    LxForm: { ...stub('LxForm'), emits: ['actionClick'] },
    LxList: stub('LxList'),
    LxLoader: stub('LxLoader'),
    LxLoaderView: stub('LxLoaderView'),
    LxModal: { ...stub('LxModal'), methods: { open() {}, close() {} } },
    LxRow: stub('LxRow'),
    LxSection: stub('LxSection'),
    LxStateDisplay: stub('LxStateDisplay'),
    LxTextInput: stub('LxTextInput'),
    LxToolbar: stub('LxToolbar'),
    LxToolbarGroup: stub('LxToolbarGroup'),
    lxDateUtils: { formatDate: (d) => d, formatDateTime: (d) => d },
  };
});
vi.mock('@/components/ChordSvg.vue', () => ({ default: { template: '<div />' } }));
vi.mock('vue-gtag', () => ({ event: vi.fn() }));
vi.mock('@vueuse/head', () => ({ useHead: vi.fn() }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({
    push: vi.fn(),
    replace: mocks.replace,
    resolve: () => ({ path: '/' }),
  }),
}));
vi.mock('@/services/akordiService', () => ({
  default: {
    parseUrl: (url) => (url ? Number.parseInt(url, 10) : null),
    getSong: mocks.getSong,
    getArtist: mocks.getArtist,
    getTag: mocks.getTag,
    getSongs: async () => ({ data: { content: [], totalElements: 0 } }),
  },
}));
vi.mock('@/services/songbookService', () => ({
  default: {
    findAll: async () => ({ data: [{ id: 5, name: 'Mine' }] }),
    getSongSongbooks: async () => ({ data: [5] }),
    removeSong: mocks.removeSong,
  },
}));
vi.mock('@/stores/useAccountPreferencesStore', () => ({
  default: () => ({ getSongPreferences: mocks.getSongPreferences }),
}));
vi.mock('@/stores/useAuthStore', () => ({ default: () => ({ isAuthenticated: () => true }) }));
vi.mock('@/stores/useNotifyStore', () => ({
  default: () => ({ pushError: mocks.pushError, pushSuccess: vi.fn() }),
}));
vi.mock('@/stores/useSettingsStore', () => ({
  default: () => ({ showChords: true, showAbc: false, instrument: 'guitar' }),
}));
const viewStore = { title: '', $reset: vi.fn() };
vi.mock('@/stores/useViewStore', () => ({ default: () => viewStore }));
vi.mock('@/utils/texts', () => ({ listTexts: () => ({}) }));

import ArtistView from '@/views/ArtistView.vue';
import SongView from '@/views/SongView.vue';
import TagView from '@/views/TagView.vue';

const songOf = (id) => ({
  id,
  title: `Song ${id}`,
  url: `/song/${id}-song`,
  body: 'Am\nla',
  mainArtist: { id: 1, title: 'Artist' },
});

let wrapper;

beforeEach(() => {
  vi.clearAllMocks();
  setActivePinia(createPinia());
  mocks.route = reactive({ name: 'akordiSongView', params: { url: '1-song' }, fullPath: '/' });
  mocks.getSong.mockImplementation(async (id) => ({ data: songOf(id) }));
  mocks.getSongPreferences.mockResolvedValue({ transposeOffset: 0 });
  viewStore.title = '';
});

afterEach(() => {
  wrapper.unmount();
  vi.unstubAllGlobals();
});

describe('leaving a page before it has loaded', () => {
  it.each([
    ['song', SongView, mocks.getSong, { ...songOf(1), url: '/song/1-other' }],
    ['artist', ArtistView, mocks.getArtist, { id: 1, title: 'A', url: '/band/1-other' }],
    ['tag', TagView, mocks.getTag, { id: 1, title: 'T', url: '/tag/1-other' }],
  ])('a late %s neither redirects nor changes the header', async (_, view, request, data) => {
    let respond;
    request.mockReturnValue(
      new Promise((resolve) => {
        respond = () => resolve({ data });
      })
    );
    wrapper = mount(view);
    mocks.route.params = {};
    wrapper.unmount();
    respond();
    await flushPromises();

    expect(mocks.replace).not.toHaveBeenCalled();
    expect(viewStore.title).toBe('');
  });
});

describe('SongView', () => {
  it('does not apply the previous song transposition to the next song', async () => {
    let respond;
    mocks.getSongPreferences.mockReturnValueOnce(
      new Promise((resolve) => {
        respond = () => resolve({ transposeOffset: 2 });
      })
    );
    wrapper = mount(SongView);
    await flushPromises();
    mocks.route.params = { url: '2-song' };
    await flushPromises();
    respond();
    await flushPromises();

    expect(viewStore.title).toBe('Song 2');
    expect(wrapper.html()).toContain('Am');
    expect(wrapper.html()).not.toContain('Bm');
  });

  it('unticks a songbook once the song is removed from it', async () => {
    wrapper = mount(SongView);
    await flushPromises();
    wrapper.findComponent({ name: 'LxForm' }).vm.$emit('actionClick', 'addToList');
    await flushPromises();
    const checkbox = () => wrapper.findComponent({ name: 'LxCheckbox' });
    expect(checkbox().props('modelValue')).toBe(true);

    checkbox().vm.$emit('update:modelValue', false);
    await flushPromises();

    expect(mocks.removeSong).toHaveBeenCalledWith('5', 1);
    expect(checkbox().props('modelValue')).toBe(false);
  });

  it('stops requesting animation frames when autoscroll is turned off', async () => {
    const requestFrame = vi.fn(() => 1);
    vi.stubGlobal('requestAnimationFrame', requestFrame);
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    wrapper = mount(SongView);
    await flushPromises();
    const click = async (label) => {
      wrapper
        .findAllComponents({ name: 'LxButton' })
        .find((button) => button.props('label') === `pages.akordiSongView.autoScroll.${label}`)
        .vm.$emit('click');
      await nextTick();
    };

    await click('playDescription');
    expect(requestFrame).toHaveBeenCalledTimes(1);
    await click('stopDescription');
    expect(requestFrame).toHaveBeenCalledTimes(1);
  });
});
