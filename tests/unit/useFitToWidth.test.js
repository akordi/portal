import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick, ref } from 'vue';
import useFitToWidth from '@/hooks/useFitToWidth';

const PARENT_FONT_PX = 16;
// Monospace-like: content width is proportional to the rendered font-size.
const CONTENT_WIDTH_PER_FONT_PX = 25;

function mountSheet({ available, baseFontSize = ref(1), minScale = 0.7 }) {
  const box = { available };
  const wrapper = mount(
    {
      setup() {
        const el = ref(null);
        const fit = useFitToWidth(el, { baseFontSize, content: () => 'la', minScale });
        return { el, ...fit, baseFontSize };
      },
      template: '<div><p ref="el" :style="{ fontSize: baseFontSize * scale + \'em\' }">la</p></div>',
    },
    { attachTo: document.body }
  );
  const p = wrapper.find('p').element;
  const renderedPx = () => PARENT_FONT_PX * Number.parseFloat(p.style.fontSize);

  Object.defineProperty(p, 'clientWidth', { get: () => box.available });
  vi.spyOn(window, 'getComputedStyle').mockImplementation((node) => ({
    fontSize: `${node === p ? renderedPx() : PARENT_FONT_PX}px`,
  }));
  vi.spyOn(document, 'createRange').mockReturnValue({
    selectNodeContents: () => {},
    getBoundingClientRect: () => ({ width: renderedPx() * CONTENT_WIDTH_PER_FONT_PX }),
  });
  return { wrapper, box };
}

async function resizeTo(box, available) {
  box.available = available;
  window.dispatchEvent(new Event('resize'));
  vi.runAllTimers();
  await nextTick();
}

describe('useFitToWidth', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('shrinks just enough for the content to fit', async () => {
    vi.useFakeTimers();
    const { wrapper, box } = mountSheet({ available: 400 });
    await resizeTo(box, 360); // content is 400px wide unscaled

    expect(wrapper.vm.scale).toBe(0.9);
  });

  it('stops at minScale', async () => {
    vi.useFakeTimers();
    const { wrapper, box } = mountSheet({ available: 400 });
    await resizeTo(box, 200);

    expect(wrapper.vm.scale).toBe(0.7);
  });

  it('grows back when more width becomes available', async () => {
    vi.useFakeTimers();
    const { wrapper, box } = mountSheet({ available: 400 });
    await resizeTo(box, 360);
    await resizeTo(box, 800);

    expect(wrapper.vm.scale).toBe(1);
  });

  it('refits when the base font size changes', async () => {
    vi.useFakeTimers();
    const baseFontSize = ref(1);
    const { wrapper, box } = mountSheet({ available: 400, baseFontSize });
    await resizeTo(box, 360);

    baseFontSize.value = 1.2;
    await flushPromises();

    expect(wrapper.vm.scale).toBe(0.75);
  });

  it('is ready once the element is mounted, even when nothing can be measured', async () => {
    const wrapper = mount({
      setup() {
        const el = ref(null);
        return { el, ...useFitToWidth(el, { baseFontSize: ref(1), content: () => '', minScale: 0.7 }) };
      },
      template: '<p ref="el"></p>',
    });
    expect(wrapper.vm.ready).toBe(false);

    await flushPromises();

    expect(wrapper.vm.ready).toBe(true);
    expect(wrapper.vm.scale).toBe(1);
  });
});
