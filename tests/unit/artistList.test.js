import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { reactive } from 'vue';

const { getArtists, push, holder } = vi.hoisted(() => ({
  getArtists: vi.fn(),
  push: vi.fn(),
  holder: {},
}));

vi.mock('@akordi/lx-ui', () => ({
  LxList: { name: 'LxList', props: ['items'], template: '<div />' },
  LxLoaderView: { name: 'LxLoaderView', template: '<div><slot /></div>' },
  LxValuePicker: { name: 'LxValuePicker', props: ['modelValue'], template: '<div />' },
}));
vi.mock('@/services/akordiService', () => ({
  default: { getArtists, getArtistLetters: () => Promise.resolve({ data: ['A', 'B'] }) },
}));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('vue-router', () => ({ useRoute: () => holder.route, useRouter: () => ({ push }) }));
vi.mock('@/stores/useViewStore', () => ({ default: () => ({ goBack: false }) }));
vi.mock('@/stores/useNotifyStore', () => ({ default: () => ({ pushError: vi.fn() }) }));
vi.mock('@/utils/texts', () => ({ listTexts: () => ({}) }));

import ArtistList from '@/views/ArtistList.vue';

const page = (title) => ({ data: { content: [{ id: 1, title, songCount: 2 }], totalElements: 1 } });
const picker = (wrapper) => wrapper.findComponent({ name: 'LxValuePicker' });
const titles = (wrapper) =>
  wrapper
    .findComponent({ name: 'LxList' })
    .props('items')
    .map((i) => i.title);

beforeEach(() => {
  vi.clearAllMocks();
  holder.route = reactive({ params: { letter: 'a' } });
  getArtists.mockImplementation(({ letter }) => Promise.resolve(page(letter)));
});

describe('ArtistList', () => {
  it('follows the letter in the URL, e.g. on browser back', async () => {
    const wrapper = mount(ArtistList);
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
    expect(picker(wrapper).props('modelValue')).toBe('a');
    expect(titles(wrapper)).toEqual(['a (2)']);
  });

  it('ignores a slow response for a letter already left', async () => {
    let resolveSlow;
    getArtists.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSlow = resolve;
      })
    );
    const wrapper = mount(ArtistList);
    await flushPromises();
    holder.route.params = { letter: 'b' };
    await flushPromises();
    resolveSlow(page('a'));
    await flushPromises();

    expect(titles(wrapper)).toEqual(['b (2)']);
  });

  it('defaults to 0 without a letter', async () => {
    holder.route = reactive({ params: {} });
    mount(ArtistList);
    await flushPromises();
    expect(getArtists.mock.calls[0][0].letter).toBe('0');
    expect(push).not.toHaveBeenCalled();
  });
});
