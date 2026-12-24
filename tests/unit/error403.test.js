import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';

import ee from '@/locales/ee.json';
import es from '@/locales/es.json';
import lt from '@/locales/lt.json';
import lv from '@/locales/lv.json';
import Error403 from '@/views/Error403.vue';

const router = { push: vi.fn(), go: vi.fn() };
vi.mock('vue-router', () => ({ useRouter: () => router }));

vi.mock('@akordi/lx-ui', () => ({
  LxErrorPage: {
    name: 'LxErrorPage',
    props: ['kind', 'actionDefinitions'],
    emits: ['actionClick'],
    template:
      '<div><button v-for="a in actionDefinitions" :key="a.id" @click="$emit(\'actionClick\', a.id)">{{ a.name }}</button></div>',
  },
}));

const messages = { lv, lt, ee, es };

describe.each(Object.keys(messages))('Error403 (%s)', (locale) => {
  const { goBack, goHome } = messages[locale].pages.error;

  function clickButton(label) {
    const wrapper = mount(Error403, {
      global: { plugins: [createI18n({ legacy: false, locale, messages })] },
    });
    return wrapper
      .findAll('button')
      .find((button) => button.text() === label)
      .trigger('click');
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('goes back from the "back" button', async () => {
    await clickButton(goBack);
    expect(router.go).toHaveBeenCalledWith(-1);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('opens the dashboard from the "home" button', async () => {
    await clickButton(goHome);
    expect(router.push).toHaveBeenCalledWith({ name: 'dashboard' });
    expect(router.go).not.toHaveBeenCalled();
  });
});
