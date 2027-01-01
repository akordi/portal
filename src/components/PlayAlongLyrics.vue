<script setup>
/**
 * The song's sheet under the play-along player: the line being sung is
 * highlighted and kept in view, and within it the chord sounding now with
 * the words sung over it.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const { t: $t } = useI18n();

// `seek` carries the time, in seconds, at which the chosen line starts.
const emit = defineEmits(['seek']);

const props = defineProps({
  // Sheet rows as the API sends them (utils/playAlongLyrics).
  rows: { type: Array, default: () => [] },
  // The cue sounding now, -1 for none.
  activeCue: { type: Number, default: -1 },
  // When each cue starts, in seconds; null for a cue that is not timed.
  cueStarts: { type: Array, default: () => [] },
});

// Share of the panel's height kept above the line being sung.
const ACTIVE_ROW_POSITION = 0.3;
// How long the panel stays where the reader scrolled it before it follows
// the playback again.
const READER_SCROLL_HOLD_MS = 5000;

const panel = ref(null);
const focusedRow = ref(-1);
let followAfter = 0;

function holdForReader() {
  followAfter = performance.now() + READER_SCROLL_HOLD_MS;
}

// When each row starts: the start of its first timed chord, null when the
// row has none.
const rowStarts = computed(() =>
  props.rows.map((row) => {
    const timed = row.chords.find(
      (piece) => piece.cue !== null && props.cueStarts[piece.cue] != null
    );
    return timed ? props.cueStarts[timed.cue] : null;
  })
);

function seekToRow(index) {
  if (rowStarts.value[index] !== null) {
    followAfter = 0;
    emit('seek', rowStarts.value[index]);
  }
}

// The nearest timed row above (step -1) or below (step 1) takes the focus.
function moveFocus(index, step) {
  let next = index + step;
  while (next >= 0 && next < props.rows.length && rowStarts.value[next] === null) {
    next += step;
  }
  if (rowStarts.value[next] != null) {
    holdForReader();
    panel.value.children[next].focus();
  }
}

// Scrolls the page just far enough to bring the panel's far edge into view.
function bringIntoView() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  panel.value.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' });
}

defineExpose({ bringIntoView });

const activeRow = computed(() =>
  props.activeCue < 0
    ? -1
    : props.rows.findIndex((row) => row.chords.some((piece) => piece.cue === props.activeCue))
);

watch(
  activeRow,
  (index) => {
    const row = panel.value?.children[index];
    if (row && performance.now() >= followAfter) {
      panel.value.scrollTop = row.offsetTop - panel.value.clientHeight * ACTIVE_ROW_POSITION;
    }
  },
  { flush: 'post' }
);

// The one row the Tab key stops at: the focused one, else the line being
// sung, else the first line that can be played from.
const tabStop = computed(() => {
  if (focusedRow.value !== -1) {
    return focusedRow.value;
  }
  return rowStarts.value[activeRow.value] != null
    ? activeRow.value
    : rowStarts.value.findIndex((start) => start !== null);
});

function rowTabindex(index) {
  if (rowStarts.value[index] === null) {
    return undefined;
  }
  return index === tabStop.value ? 0 : -1;
}
</script>

<template>
  <section
    ref="panel"
    class="play-along-lyrics"
    :aria-label="$t('pages.playAlong.lyrics')"
    @wheel.passive="holdForReader"
    @touchmove.passive="holdForReader"
    @pointerdown="holdForReader"
    @focusout="focusedRow = -1"
  >
    <div
      v-for="(row, index) in rows"
      :key="index"
      class="play-along-lyrics-row"
      :class="{ 'is-active': index === activeRow, 'is-timed': rowStarts[index] !== null }"
      :role="rowStarts[index] === null ? undefined : 'button'"
      :tabindex="rowTabindex(index)"
      :aria-current="index === activeRow ? 'time' : undefined"
      @click="seekToRow(index)"
      @keydown.enter.prevent="seekToRow(index)"
      @keydown.space.prevent="seekToRow(index)"
      @keydown.down.prevent="moveFocus(index, 1)"
      @keydown.up.prevent="moveFocus(index, -1)"
      @focus="focusedRow = index"
    >
      <div v-if="row.chords.length" class="play-along-lyrics-line">
        <span
          v-for="(piece, n) in row.chords"
          :key="n"
          :class="{ 'is-chord': piece.cue !== null, 'is-now': piece.cue === activeCue }"
          >{{ piece.text }}</span
        >
      </div>
      <div v-if="row.lyrics.length" class="play-along-lyrics-line">
        <span
          v-for="(piece, n) in row.lyrics"
          :key="n"
          :class="{ 'is-now': piece.cue === activeCue }"
          >{{ piece.text }}</span
        >
      </div>
    </div>
  </section>
</template>

<style scoped>
.play-along-lyrics {
  /* The rows' offsetTop is measured from the panel. */
  position: relative;
  max-height: min(24rem, 45vh);
  overflow: auto;
  scroll-behavior: smooth;
  scroll-margin-bottom: var(--space-0500);
  padding: var(--space-0500);
  border: 1px solid var(--color-chrome);
  border-radius: 8px;
  background: var(--color-region);
  font-family: monospace;
  line-height: 1.4;
  white-space: pre;
  tab-size: 8;
  color: var(--color-data);
}
.play-along-lyrics-row {
  /* As wide as the longest line, so the highlight covers a scrolled-to end. */
  min-width: max-content;
  padding: 0 var(--space-0500);
  border-radius: 4px;
}
.play-along-lyrics-row.is-timed {
  cursor: pointer;
}
/* Not on touch screens, where the hover stays on the line last tapped. */
@media (hover: hover) {
  .play-along-lyrics-row.is-timed:hover {
    background: var(--color-region-hover);
    color: var(--color-region-hover-foreground);
  }
}
.play-along-lyrics-row:focus-visible {
  outline: 2px solid var(--color-brand);
  outline-offset: -2px;
}
.play-along-lyrics-row.is-active {
  background: var(--color-region-2);
  /* The band reaches a little past the row, clear of the line under the
     current words, without making the row taller. */
  box-shadow: 0 0 0 2px var(--color-region-2);
}
/* An empty line still takes a line's height. */
.play-along-lyrics-line {
  min-height: 1.4em;
}
.play-along-lyrics-line > span {
  transition: background-color 0.15s ease;
}
.is-chord {
  font-weight: 700;
}
/* The same colours as the chord sounding now on the player's timeline. */
.is-now {
  background: var(--color-highlight-background);
  color: var(--color-highlight-foreground);
}
/* The words get the timeline's line as well; under the chord it would sit
   against the words' highlight. */
.is-now:not(.is-chord) {
  /* Room between the words and the line; padding on inline text moves
     nothing. */
  padding-bottom: 2px;
  box-shadow: inset 0 -2px 0 var(--color-brand);
}

@media (prefers-reduced-motion: reduce) {
  .play-along-lyrics {
    scroll-behavior: auto;
  }
  .play-along-lyrics-line > span {
    transition: none;
  }
}
</style>
