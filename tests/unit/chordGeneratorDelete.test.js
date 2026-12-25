import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

const { service, replace, confirmStore, notify, auth } = vi.hoisted(() => ({
  service: {
    findOne: vi.fn(),
    getMyRating: vi.fn(),
    getMyPermissions: vi.fn(),
    delete: vi.fn(),
  },
  replace: vi.fn(),
  confirmStore: { push: vi.fn(), $state: { isOpen: false } },
  notify: { pushError: vi.fn(), pushSuccess: vi.fn() },
  auth: { signedIn: true },
}));

vi.mock('@akordi/lx-ui', () => ({
  LxButton: {
    name: 'LxButton',
    props: ['label'],
    emits: ['click'],
    template: '<button @click="$emit(\'click\')" />',
  },
  LxLoaderView: { name: 'LxLoaderView', template: '<div><slot /></div>' },
  LxRating: { name: 'LxRating', template: '<div />' },
}));
vi.mock('@/components/ChordPlayer.vue', () => ({
  default: { name: 'ChordPlayer', template: '<div />' },
}));
vi.mock('@/services/chordgenSongService', () => ({ default: service }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: 'song-1' } }),
  useRouter: () => ({ push: vi.fn(), replace }),
}));
vi.mock('@/stores/useAccountPreferencesStore', () => ({ default: () => ({}) }));
vi.mock('@/stores/useAuthStore', () => ({
  default: () => ({ isAuthenticated: () => auth.signedIn }),
}));
vi.mock('@/stores/useConfirmStore', () => ({ default: () => confirmStore }));
vi.mock('@/stores/useNotifyStore', () => ({ default: () => notify }));
vi.mock('@/stores/useSettingsStore', () => ({ default: () => ({ instrument: 'guitar' }) }));
vi.mock('@/stores/useViewStore', () => ({ default: () => ({}) }));

import ChordGeneratorView from '@/views/ChordGeneratorView.vue';

async function mountPage() {
  const wrapper = mount(ChordGeneratorView, {
    global: { mocks: { $t: (key) => key } },
  });
  await flushPromises();
  return wrapper;
}
const deleteButton = (wrapper) => wrapper.find('#deleteGeneratedChords');

beforeEach(() => {
  vi.clearAllMocks();
  auth.signedIn = true;
  service.findOne.mockResolvedValue({ data: { id: 'song-1', title: 'Song', segments: [] } });
  service.getMyRating.mockResolvedValue({ data: { rating: null } });
  service.getMyPermissions.mockResolvedValue({ data: { canDelete: true } });
  service.delete.mockResolvedValue({});
});

describe('deleting generated chords', () => {
  it('hides the button without permission, a session, or a generated song', async () => {
    service.getMyPermissions.mockResolvedValueOnce({ data: { canDelete: false } });
    expect(deleteButton(await mountPage()).exists()).toBe(false);

    service.getMyPermissions.mockRejectedValueOnce(new Error('offline'));
    expect(deleteButton(await mountPage()).exists()).toBe(false);

    service.getMyPermissions.mockClear();
    auth.signedIn = false;
    expect(deleteButton(await mountPage()).exists()).toBe(false);

    auth.signedIn = true;
    service.findOne.mockResolvedValue({ data: { id: '7', songUrl: 'song', segments: [] } });
    expect(deleteButton(await mountPage()).exists()).toBe(false);
    expect(service.getMyPermissions).not.toHaveBeenCalled();
  });

  it('deletes only after confirmation, then returns to the list', async () => {
    const wrapper = await mountPage();
    await deleteButton(wrapper).trigger('click');
    expect(confirmStore.push).toHaveBeenCalledOnce();
    expect(service.delete).not.toHaveBeenCalled();

    await confirmStore.push.mock.calls[0][4]();
    expect(service.delete).toHaveBeenCalledWith('song-1');
    expect(notify.pushSuccess).toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith({ name: 'chordGeneratorList' });
  });

  it('stays on the page when deleting fails', async () => {
    service.delete.mockRejectedValue(new Error('boom'));
    await deleteButton(await mountPage()).trigger('click');
    await confirmStore.push.mock.calls[0][4]();
    expect(notify.pushError).toHaveBeenCalledWith('pages.chordGenerator.delete.error');
    expect(replace).not.toHaveBeenCalled();
  });
});
