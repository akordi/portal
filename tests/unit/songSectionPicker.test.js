import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => vi.resetModules());

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('@akordi/lx-ui', () => ({
  LxValuePicker: {
    name: 'LxValuePicker',
    props: ['modelValue', 'items'],
    emits: ['update:modelValue'],
    template: '<div />',
  },
}));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));

import SongSectionPicker from '@/components/SongSectionPicker.vue';

describe('SongSectionPicker', () => {
  it('marks the current section and opens the picked one', () => {
    const wrapper = mount(SongSectionPicker, { props: { current: 'songSearch' } });
    const picker = wrapper.findComponent({ name: 'LxValuePicker' });

    expect(picker.props('modelValue')).toBe('songSearch');
    expect(picker.props('items')).toContainEqual({
      id: 'songListTop',
      name: 'pages.songListTop.title',
    });

    picker.vm.$emit('update:modelValue', 'songListTop');
    expect(push).toHaveBeenCalledWith({ name: 'songListTop' });
  });
});
