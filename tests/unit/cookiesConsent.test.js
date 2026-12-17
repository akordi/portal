import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { ref } from 'vue';
import CookiesConsent from '@/components/CookiesConsent.vue';

const { hasConsent, addGtag, consentGrantedAll } = vi.hoisted(() => ({
  hasConsent: { value: false },
  addGtag: vi.fn(),
  consentGrantedAll: vi.fn(),
}));

vi.mock('@akordi/lx-ui', () => ({
  LxButton: {
    name: 'LxButton',
    props: ['label', 'kind', 'icon', 'title'],
    emits: ['click'],
    template: '<button @click="$emit(\'click\')">{{ label }}</button>',
  },
}));
vi.mock('vue-gtag', () => ({
  addGtag,
  consentGrantedAll,
  useConsent: () => ({ hasConsent: ref(hasConsent.value) }),
}));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('@/utils/asyncComponent', () => ({ default: () => Promise.resolve() }));

const VAR = '--cookie-banner-height';
const heightVar = () => document.documentElement.style.getPropertyValue(VAR);
const offsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');

beforeEach(() => {
  vi.clearAllMocks();
  hasConsent.value = false;
  // jsdom does no layout, so give the banner a height to report.
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get: () => 190,
  });
});

afterEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', offsetHeight);
  document.documentElement.style.removeProperty(VAR);
  document.querySelectorAll('link[data-gtag-preload]').forEach((el) => el.remove());
  document.cookie = '_ga=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
});

describe('CookiesConsent banner height', () => {
  it('publishes its height while open so sticky toolbars can sit above it', async () => {
    const wrapper = mount(CookiesConsent, { attachTo: document.body });
    await flushPromises();

    expect(wrapper.find('.cookies-wrapper').exists()).toBe(true);
    expect(heightVar()).toBe('190px');
    wrapper.unmount();
  });

  it('clears the height once the visitor accepts', async () => {
    const wrapper = mount(CookiesConsent, { attachTo: document.body });
    await flushPromises();

    await wrapper.findAll('button')[0].trigger('click');
    await flushPromises();

    expect(wrapper.find('.cookies-wrapper').exists()).toBe(false);
    expect(heightVar()).toBe('');
    expect(addGtag).toHaveBeenCalled();
    wrapper.unmount();
  });

  it('clears the height once the visitor closes it', async () => {
    const wrapper = mount(CookiesConsent, { attachTo: document.body });
    await flushPromises();

    await wrapper.findAll('button')[1].trigger('click');
    await flushPromises();

    expect(heightVar()).toBe('');
    expect(addGtag).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('never sets the height when consent was already given', async () => {
    hasConsent.value = true;
    const wrapper = mount(CookiesConsent, { attachTo: document.body });
    await flushPromises();

    expect(wrapper.find('.cookies-wrapper').exists()).toBe(false);
    expect(heightVar()).toBe('');
    wrapper.unmount();
  });
});

describe('CookiesConsent gtag.js preload', () => {
  const GTAG_PROVIDE = { global: { provide: { appConfig: { gtagId: 'G-TEST123' } } } };

  it('preloads gtag.js on accept, before addGtag actually loads it', async () => {
    const wrapper = mount(CookiesConsent, { attachTo: document.body, ...GTAG_PROVIDE });
    await flushPromises();

    await wrapper.findAll('button')[0].trigger('click');
    await flushPromises();

    const link = document.querySelector('link[data-gtag-preload]');
    expect(link).toBeTruthy();
    expect(link.rel).toBe('preload');
    expect(link.getAttribute('href')).toBe(
      'https://www.googletagmanager.com/gtag/js?id=G-TEST123&l=dataLayer'
    );
    wrapper.unmount();
  });

  it('also preloads for a returning visitor with a stored _ga consent cookie', async () => {
    document.cookie = '_ga=GA1.1.123; path=/;';
    const wrapper = mount(CookiesConsent, { attachTo: document.body, ...GTAG_PROVIDE });
    await flushPromises();

    expect(document.querySelector('link[data-gtag-preload]')).toBeTruthy();
    wrapper.unmount();
  });

  it('does nothing without a configured gtagId', async () => {
    const wrapper = mount(CookiesConsent, { attachTo: document.body });
    await flushPromises();

    await wrapper.findAll('button')[0].trigger('click');
    await flushPromises();

    expect(document.querySelector('link[data-gtag-preload]')).toBeFalsy();
    wrapper.unmount();
  });
});
