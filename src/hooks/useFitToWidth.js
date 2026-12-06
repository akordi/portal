import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue';

const RESIZE_DEBOUNCE_MS = 150;

const fontPx = (node) => Number.parseFloat(getComputedStyle(node).fontSize);

function contentWidth(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect().width;
}

/**
 * Font scale (minScale..1) at which the element's unwrappable content fits its
 * own width. Apply it on top of `baseFontSize` (in em); content narrower than
 * minScale allows is left to overflow.
 *
 * `ready` turns true after the first measurement, so the element can stay
 * hidden until then instead of painting unscaled and then shrinking.
 */
export default function useFitToWidth(elRef, { baseFontSize, content, minScale }) {
  const scale = ref(1);
  const ready = ref(false);

  function fit() {
    const el = elRef.value;
    if (!el) return;
    ready.value = true;

    const available = el.clientWidth;
    if (!available) return;
    const width = contentWidth(el);
    if (!width) return;

    // Content width is proportional to font-size, so work from the font-size
    // actually rendered: it stays correct even if `scale` is not painted yet.
    const fittingPx = (fontPx(el) * available) / width;
    const unscaledPx = fontPx(el.parentElement) * baseFontSize.value;
    const fitting = Math.floor((fittingPx / unscaledPx) * 1000) / 1000;
    scale.value = Math.min(1, Math.max(minScale, fitting));
  }

  let resizeTimeout = null;
  const onResize = () => {
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(fit, RESIZE_DEBOUNCE_MS);
  };

  // Measure once the flush is done (v-show on an ancestor is applied late in
  // it); still ahead of the next paint.
  watch([elRef, content, baseFontSize], () => nextTick(fit));

  onMounted(() => window.addEventListener('resize', onResize, { passive: true }));

  onUnmounted(() => {
    window.removeEventListener('resize', onResize);
    clearTimeout(resizeTimeout);
  });

  return { scale, ready };
}
