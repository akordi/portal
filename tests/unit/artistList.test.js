import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { reactive } from 'vue';
import { createPinia, setActivePinia } from 'pinia';

vi.hoisted(() => vi.resetModules());

const { getArtists, holder } = vi.hoisted(() => ({
  getArtists: vi.fn(),
  holder: {},
}));

vi.mock('@akordi/lx-ui', () => ({
  LxList: { name: 'LxList', props: ['items'], template: '<div />' },
}));
vi.mock('@/services/akordiService', () => ({
  default: { getArtists, getArtistLetters: () => Promise.resolve({ data: ['A', 'B'] }) },
}));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('vue-router', () => ({
  useRoute: () => holder.route,
  useRouter: () => ({
    resolve: ({ name, params }) => ({
      path: name === 'akordiArtistList' ? '/akordi/artists' : `/find/${params.letter}`,
    }),
  }),
}));
vi.mock('@vueuse/head', () => ({
  useHead: (head) => {
    holder.head = head;
  },
}));
vi.mock('@/stores/useViewStore', () => ({ default: () => ({ goBack: false }) }));
vi.mock('@/stores/useNotifyStore', () => ({ default: () => ({ pushError: vi.fn() }) }));
vi.mock('@/utils/texts', () => ({ listTexts: () => ({}) }));

import ArtistList from '@/views/ArtistList.vue';

const page = (title) => ({
  data: { content: [{ id: 1, title, url: `/band/1-${title}`, songCount: 2 }], totalElements: 1 },
});
const RouterLink = { props: ['to'], template: '<a><slot /></a>' };
const mountList = () => mount(ArtistList, { global: { components: { RouterLink } } });
const current = (wrapper) => wrapper.find('[aria-current="page"]').text();
const titles = (wrapper) =>
  wrapper
    .findComponent({ name: 'LxList' })
    .props('items')
    .map((i) => i.title);

beforeEach(() => {
  vi.clearAllMocks();
  setActivePinia(createPinia());
  holder.route = reactive({ params: { letter: 'a' } });
  getArtists.mockImplementation(({ letter }) => Promise.resolve(page(letter)));
});

describe('ArtistList', () => {
  it('follows the letter in the URL, e.g. on browser back', async () => {
    const wrapper = mountList();
    await flushPromises();
    holder.route.params = { letter: 'b' };
    await flushPromises();
    holder.route.params = { letter: 'a' };
    await flushPromises();

    expect(getArtists.mock.calls.map(([q]) => [q.letter, q.page])).toEqual([
      ['a', 0],
      ['b', 0],
      ['a', 0],
    ]);
    expect(current(wrapper)).toBe('A');
    expect(titles(wrapper)).toEqual(['a (2)']);
  });

  it('ignores a slow response for a letter already left', async () => {
    let resolveSlow;
    getArtists.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSlow = resolve;
      })
    );
    const wrapper = mountList();
    await flushPromises();
    holder.route.params = { letter: 'b' };
    await flushPromises();
    resolveSlow(page('a'));
    await flushPromises();

    expect(titles(wrapper)).toEqual(['b (2)']);
  });

  it('opens the letter A without one, under a single canonical address', async () => {
    holder.route = reactive({ params: {} });
    const wrapper = mountList();
    await flushPromises();
    expect(getArtists.mock.calls[0][0].letter).toBe('a');
    expect(holder.head.link.value[0].href).toMatch(/\/akordi\/artists$/);
    expect(wrapper.findComponent({ name: 'LxList' }).props('items')[0].href).toEqual({
      name: 'akordiArtistView',
      params: { url: '1-a' },
    });
  });

  it('keeps a letter without artists out of the search index', async () => {
    getArtists.mockResolvedValue({ data: { content: [], totalElements: 0 } });
    holder.route = reactive({ params: { letter: 'q' } });
    mountList();
    await flushPromises();
    expect(holder.head.meta.value).toContainEqual({ name: 'robots', content: 'noindex,follow' });
  });
});
