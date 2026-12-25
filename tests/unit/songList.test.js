import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => vi.resetModules());

const { getSongs, push, pushError } = vi.hoisted(() => ({
  getSongs: vi.fn(),
  push: vi.fn(),
  pushError: vi.fn(),
}));

vi.mock('@akordi/lx-ui', () => ({
  LxList: {
    name: 'LxList',
    props: ['items', 'showLoadMore'],
    emits: ['action-click', 'load-more'],
    template: '<div />',
  },
  LxValuePicker: { name: 'LxValuePicker', template: '<div />' },
}));
vi.mock('@/services/akordiService', () => ({ default: { getSongs } }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/stores/useViewStore', () => ({ default: () => ({ goBack: false }) }));
vi.mock('@/stores/useNotifyStore', () => ({ default: () => ({ pushError }) }));
vi.mock('@/utils/texts', () => ({ listTexts: () => ({}) }));

import SongListNew from '@/views/SongListNew.vue';
import SongListTop from '@/views/SongListTop.vue';

const songs = (id) => ({
  data: {
    content: [{ id, title: 'Song', url: `/song/${id}-song`, mainArtist: { title: 'Band' } }],
    totalElements: 2,
  },
});

beforeEach(() => vi.clearAllMocks());

describe.each([
  ['songListNew', SongListNew, 'createdDate,desc'],
  ['songListTop', SongListTop, 'songTop.visitsWeekly,desc'],
])('%s', (section, view, sort) => {
  it('loads its songs page by page and opens the picked one', async () => {
    getSongs.mockResolvedValueOnce(songs(1)).mockResolvedValueOnce(songs(2));
    const wrapper = mount(view);
    await flushPromises();
    const list = wrapper.findComponent({ name: 'LxList' });
    expect(getSongs).toHaveBeenLastCalledWith({ size: 40, page: 0, sort });
    expect(list.props('showLoadMore')).toBe(true);

    list.vm.$emit('load-more');
    await flushPromises();
    expect(getSongs).toHaveBeenLastCalledWith({ size: 40, page: 1, sort });
    expect(list.props('items').map((song) => song.id)).toEqual([1, 2]);
    expect(list.props('showLoadMore')).toBe(false);

    list.vm.$emit('action-click', 'click', '2');
    expect(push).toHaveBeenCalledWith({
      name: `${section}SongView`,
      params: { url: '2-song' },
    });
  });

  it('shows its own error when loading fails', async () => {
    const down = new Error('down');
    getSongs.mockRejectedValue(down);
    const errorHandler = vi.fn();
    mount(view, { global: { config: { errorHandler } } });
    await flushPromises();
    expect(pushError).toHaveBeenCalledWith(`pages.${section}.list.error`);
    expect(errorHandler.mock.calls[0][0]).toBe(down);
  });
});
