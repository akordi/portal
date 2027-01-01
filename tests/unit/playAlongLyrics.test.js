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
const seekTo = vi.hoisted(() => vi.fn());
vi.mock('@/components/ChordPlayer.vue', () => ({
  default: {
    name: 'ChordPlayer',
    props: ['segments', 'transpose'],
    emits: ['timeupdate', 'update:transpose', 'play'],
    methods: { seekTo: (...args) => seekTo(...args) },
    template: '<div><slot /></div>',
  },
}));

const findOne = vi.fn();
vi.mock('@/services/chordgenSongService', () => ({
  default: { findOne: (...args) => findOne(...args) },
}));

import ChordGeneratorView from '@/views/ChordGeneratorView.vue';
import PlayAlongLyrics from '@/components/PlayAlongLyrics.vue';

const chord = (text, cue) => ({ text, cue });
const plain = (text) => ({ text, cue: null });
const firstLine = {
  chords: [plain('   '), chord('D', 0), plain('     '), chord('G', 1)],
  lyrics: [plain('Lat'), chord('vija, ', 0), chord('Tu', 1)],
};
const blankLine = { chords: [], lyrics: [plain('')] };

const segments = [
  { start: 0, end: 2, label: 'D' },
  { start: 2, end: 4, label: 'G' },
  { start: 4, end: 6, label: 'A' },
];
const rows = [
  firstLine,
  blankLine,
  { chords: [plain('     '), chord('A', 2)], lyrics: [plain('mana '), chord('osta', 2)] },
];
const lyrics = {
  rows,
  cues: [
    { start: 0, end: 2 },
    { start: 2, end: 4 },
    { start: 4, end: 6 },
  ],
};
const catalogSong = { id: '5635', songUrl: '5635-Bujans_-_Dzimtas_Majas', segments, lyrics };

async function mountView({ playAlongLyricsEnabled = 'true', song = catalogSong } = {}) {
  findOne.mockResolvedValue({ data: { ...song } });
  const wrapper = mount(ChordGeneratorView, {
    global: { provide: { appConfig: { playAlongLyricsEnabled } } },
  });
  await flushPromises();
  return wrapper;
}

const nowTexts = (wrapper) => wrapper.findAll('.is-now').map((piece) => piece.text());

describe('PlayAlongLyrics', () => {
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
  // Hm (cues 2 and 3) is not in the recording.
  const rows = [
    firstLine,
    blankLine,
    { chords: [chord('Hm', 2)], lyrics: [chord('kur', 2)] },
    {
      chords: [chord('Hm', 3), plain('   '), chord('A', 4)],
      lyrics: [chord('mana ', 3), chord('osta', 4)],
    },
  ];
  const cueStarts = [1, 2, null, null, 7];
  const mountLyrics = () =>
    mount(PlayAlongLyrics, { props: { rows, cueStarts }, attachTo: document.body });
  const lines = (wrapper) => wrapper.findAll('.play-along-lyrics-row');

  it('plays from a clicked line, at its first chord that is timed', async () => {
    const wrapper = mountLyrics();
    await lines(wrapper)[3].trigger('click');
    await lines(wrapper)[0].trigger('click');
    expect(wrapper.emitted('seek')).toEqual([[7], [1]]);
    wrapper.unmount();
  });

  it('offers only the lines that are timed', async () => {
    const wrapper = mountLyrics();
    await lines(wrapper)[1].trigger('click');
    await lines(wrapper)[2].trigger('click');
    expect(wrapper.emitted('seek')).toBeUndefined();
    expect(lines(wrapper).map((line) => line.attributes('role'))).toEqual([
      'button',
      undefined,
      undefined,
      'button',
    ]);
    wrapper.unmount();
  });

  it('is played from the keyboard: one Tab stop, arrows between lines, Enter to play', async () => {
    const wrapper = mountLyrics();
    expect(lines(wrapper).map((line) => line.attributes('tabindex'))).toEqual([
      '0',
      undefined,
      undefined,
      '-1',
    ]);

    lines(wrapper)[0].element.focus();
    await lines(wrapper)[0].trigger('keydown', { key: 'ArrowDown' });
    expect(document.activeElement).toBe(lines(wrapper)[3].element);
    await lines(wrapper)[3].trigger('keydown', { key: 'Enter' });
    expect(wrapper.emitted('seek')).toEqual([[7]]);
    wrapper.unmount();
  });

  it('puts the Tab stop on the line being sung', async () => {
    const wrapper = mountLyrics();
    await wrapper.setProps({ activeCue: 4 });
    expect(lines(wrapper)[3].attributes('tabindex')).toBe('0');
    expect(lines(wrapper)[0].attributes('tabindex')).toBe('-1');
    wrapper.unmount();
  });

  describe('following the playback', () => {
    const scrollable = (wrapper) => {
      const panel = wrapper.find('.play-along-lyrics');
      Object.defineProperty(panel.element, 'clientHeight', { value: 100 });
      Object.defineProperty(panel.element.children[0], 'offsetTop', { value: 130 });
      Object.defineProperty(panel.element.children[3], 'offsetTop', { value: 400 });
      return panel;
    };

    it.each(['wheel', 'touchmove', 'pointerdown'])(
      'stays where the reader put it with %s, for five seconds',
      async (event) => {
        const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
        const wrapper = mountLyrics();
        const panel = scrollable(wrapper);

        await panel.trigger(event);
        await wrapper.setProps({ activeCue: 4 });
        expect(panel.element.scrollTop).toBe(0);

        now.mockReturnValue(5999);
        await wrapper.setProps({ activeCue: 0 });
        expect(panel.element.scrollTop).toBe(0);

        now.mockReturnValue(6000);
        await wrapper.setProps({ activeCue: 4 });
        expect(panel.element.scrollTop).toBe(370);
        now.mockRestore();
        wrapper.unmount();
      }
    );

    it('follows again at once after a click on a line', async () => {
      const wrapper = mountLyrics();
      const panel = scrollable(wrapper);

      await panel.trigger('wheel');
      await lines(wrapper)[3].trigger('click');
      await wrapper.setProps({ activeCue: 0 });
      expect(panel.element.scrollTop).toBe(100);
      wrapper.unmount();
    });
  });
});

describe('ChordGeneratorView lyrics', () => {
  it('follows the playback with the lyrics the API sends', async () => {
    const wrapper = await mountView();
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

  it('shows no lyrics for a song the API sends none for', async () => {
    const wrapper = await mountView({ song: { id: 'uuid', segments } });
    expect(wrapper.findComponent({ name: 'ChordPlayer' }).exists()).toBe(true);
    expect(wrapper.findComponent(PlayAlongLyrics).exists()).toBe(false);
  });

  it('brings the lyrics into view the first time the song plays', async () => {
    const wrapper = await mountView();
    const panel = wrapper.find('.play-along-lyrics').element;
    panel.scrollIntoView = vi.fn();
    window.matchMedia = () => ({ matches: false });
    const player = wrapper.findComponent({ name: 'ChordPlayer' });

    player.vm.$emit('play');
    expect(panel.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' });

    player.vm.$emit('play');
    expect(panel.scrollIntoView).toHaveBeenCalledTimes(1);
    delete window.matchMedia;
  });

  it('stays off when the feature is switched off', async () => {
    const wrapper = await mountView({ playAlongLyricsEnabled: 'false' });
    expect(wrapper.findComponent(PlayAlongLyrics).exists()).toBe(false);
  });
});
