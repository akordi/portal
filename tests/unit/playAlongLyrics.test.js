import { describe, it, expect, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('@akordi/lx-ui', () => ({
  LxLoaderView: { template: '<div><slot /></div>' },
  LxButton: { template: '<button />' },
  LxRating: { template: '<div />' },
}));
vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: '5635' } }),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('@/stores/useViewStore', () => ({ default: () => ({}) }));
vi.mock('@/stores/useNotifyStore', () => ({ default: () => ({ pushError: vi.fn() }) }));
vi.mock('@/stores/useAuthStore', () => ({ default: () => ({ isAuthorized: false }) }));
vi.mock('@/stores/useSettingsStore', () => ({ default: () => ({ instrument: 'guitar' }) }));
vi.mock('@/stores/useAccountPreferencesStore', () => ({ default: () => ({}) }));
vi.mock('@/components/ChordPlayer.vue', () => ({
  default: {
    name: 'ChordPlayer',
    props: ['segments', 'transpose'],
    emits: ['timeupdate', 'update:transpose'],
    methods: { seekTo: (...args) => seekTo(...args) },
    template: '<div><slot /></div>',
  },
}));

const seekTo = vi.fn();
const findOne = vi.fn();
const getSong = vi.fn();
vi.mock('@/services/chordgenSongService', () => ({
  default: { findOne: (...args) => findOne(...args) },
}));
vi.mock('@/services/akordiService', () => ({
  default: { getSong: (...args) => getSong(...args) },
}));

import ChordGeneratorView from '@/views/ChordGeneratorView.vue';
import PlayAlongLyrics from '@/components/PlayAlongLyrics.vue';
import { sheetRows } from '@/utils/lyricsSync';

const segments = [
  { start: 0, end: 2, label: 'D' },
  { start: 2, end: 4, label: 'G' },
  { start: 4, end: 6, label: 'A' },
];
const catalogSong = { id: '5635', songUrl: '5635-Bujans_-_Dzimtas_Majas', segments };
const body = 'Lat[D]vija, [G]Tu\n\nmana [A]osta';

async function mountView({ playAlongLyricsEnabled = 'true', song = catalogSong } = {}) {
  findOne.mockResolvedValue({ data: { ...song } });
  getSong.mockResolvedValue({ data: { body } });
  const wrapper = mount(ChordGeneratorView, {
    global: { provide: { appConfig: { playAlongLyricsEnabled } } },
  });
  await flushPromises();
  return wrapper;
}

const nowTexts = (wrapper) => wrapper.findAll('.is-now').map((piece) => piece.text());

describe('PlayAlongLyrics', () => {
  const rows = sheetRows('   <b>D</b>     <b>G</b>\nLatvija, Tu\n\n     <b>A</b>\nmana osta');

  it('renders the sheet line by line, chords above the lyrics', () => {
    const wrapper = mount(PlayAlongLyrics, { props: { rows } });
    expect(wrapper.findAll('.play-along-lyrics-line').map((line) => line.text())).toEqual([
      'D     G',
      'Latvija, Tu',
      '',
      'A',
      'mana osta',
    ]);
    expect(wrapper.find('.is-active').exists()).toBe(false);
  });

  it('highlights the line being sung and, in it, the chord with its words', () => {
    const wrapper = mount(PlayAlongLyrics, { props: { rows, activeCue: 1 } });
    expect(wrapper.findAll('.play-along-lyrics-row.is-active')).toHaveLength(1);
    expect(wrapper.find('.is-active').text()).toContain('Latvija');
    expect(nowTexts(wrapper)).toEqual(['G', 'Tu']);
  });

  it('keeps the line being sung in view', async () => {
    const wrapper = mount(PlayAlongLyrics, { props: { rows }, attachTo: document.body });
    const panel = wrapper.find('.play-along-lyrics').element;
    Object.defineProperty(panel, 'clientHeight', { value: 100 });
    Object.defineProperty(panel.children[2], 'offsetTop', { value: 400 });
    await wrapper.setProps({ activeCue: 2 });
    expect(panel.scrollTop).toBe(370);
    wrapper.unmount();
  });
});

describe('PlayAlongLyrics reader', () => {
  const rows = sheetRows('   <b>D</b>     <b>G</b>\nLatvija, Tu\n\n     <b>A</b>\nmana osta');

  it('asks to play from a line that is clicked, by its first chord', async () => {
    const wrapper = mount(PlayAlongLyrics, { props: { rows } });
    const lines = wrapper.findAll('.play-along-lyrics-row');
    await lines[2].trigger('click');
    await lines[1].trigger('click');
    expect(wrapper.emitted('seek')).toEqual([[2]]);
  });

  it('stays where the reader scrolled it, and follows again after a click on a line', async () => {
    const wrapper = mount(PlayAlongLyrics, { props: { rows }, attachTo: document.body });
    const panel = wrapper.find('.play-along-lyrics');
    Object.defineProperty(panel.element, 'clientHeight', { value: 100 });
    Object.defineProperty(panel.element.children[2], 'offsetTop', { value: 400 });
    Object.defineProperty(panel.element.children[0], 'offsetTop', { value: 30 });

    await panel.trigger('wheel');
    await wrapper.setProps({ activeCue: 2 });
    expect(panel.element.scrollTop).toBe(0);

    await wrapper.findAll('.play-along-lyrics-row')[0].trigger('click');
    await wrapper.setProps({ activeCue: 0 });
    expect(panel.element.scrollTop).toBe(0);
    await wrapper.setProps({ activeCue: 2 });
    expect(panel.element.scrollTop).toBe(370);
    wrapper.unmount();
  });
});

describe('ChordGeneratorView lyrics', () => {
  it('follows the playback with the catalog song sheet', async () => {
    const wrapper = await mountView();
    expect(getSong).toHaveBeenCalledWith('5635');
    const player = wrapper.findComponent({ name: 'ChordPlayer' });

    player.vm.$emit('timeupdate', 2.5);
    await flushPromises();
    expect(nowTexts(wrapper)).toEqual(['G', 'Tu']);

    player.vm.$emit('timeupdate', 4);
    await flushPromises();
    expect(nowTexts(wrapper)).toEqual(['A', 'osta']);
  });

  it('plays from the line that is clicked', async () => {
    const wrapper = await mountView();
    await wrapper.findAll('.play-along-lyrics-row')[2].trigger('click');
    expect(seekTo).toHaveBeenCalledWith(4);
  });

  it('shows the sheet in the key the player is transposed to', async () => {
    const wrapper = await mountView();
    const player = wrapper.findComponent({ name: 'ChordPlayer' });
    player.vm.$emit('update:transpose', 2);
    player.vm.$emit('timeupdate', 0);
    await flushPromises();
    expect(nowTexts(wrapper)).toEqual(['E', 'vija,']);
  });

  it('shows no lyrics when the sheet does not match the recording', async () => {
    const wrapper = await mountView({
      song: { ...catalogSong, segments: [{ start: 0, end: 2, label: 'F' }] },
    });
    expect(wrapper.findComponent(PlayAlongLyrics).exists()).toBe(false);
  });

  it('keeps the player when the sheet cannot be loaded', async () => {
    const wrapper = await mountView();
    getSong.mockRejectedValue(new Error('offline'));
    const failed = mount(ChordGeneratorView, {
      global: { provide: { appConfig: { playAlongLyricsEnabled: 'true' } } },
    });
    await flushPromises();
    expect(failed.findComponent({ name: 'ChordPlayer' }).exists()).toBe(true);
    expect(failed.findComponent(PlayAlongLyrics).exists()).toBe(false);
    wrapper.unmount();
  });

  it('asks for no sheet for a generated song, which has none', async () => {
    getSong.mockClear();
    const wrapper = await mountView({ song: { id: 'uuid', segments } });
    expect(getSong).not.toHaveBeenCalled();
    expect(wrapper.findComponent(PlayAlongLyrics).exists()).toBe(false);
  });

  it('stays off when the feature is switched off', async () => {
    getSong.mockClear();
    const wrapper = await mountView({ playAlongLyricsEnabled: 'false' });
    expect(getSong).not.toHaveBeenCalled();
    expect(wrapper.findComponent(PlayAlongLyrics).exists()).toBe(false);
  });
});
