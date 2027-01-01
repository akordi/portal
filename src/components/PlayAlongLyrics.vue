<script setup>
/**
 * The song's sheet under the play-along player: the line being sung is
 * highlighted and kept in view, and within it the chord sounding now with
 * the words sung over it.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const { t: $t } = useI18n();

const props = defineProps({
  // Sheet rows from sheetRows() (utils/lyricsSync).
  rows: { type: Array, default: () => [] },
  // The cue sounding now, -1 for none.
  activeCue: { type: Number, default: -1 },
});

// Share of the panel's height kept above the line being sung.
const ACTIVE_ROW_POSITION = 0.3;

const panel = ref(null);

const activeRow = computed(() =>
  props.activeCue < 0
    ? -1
    : props.rows.findIndex((row) => row.chords.some((piece) => piece.cue === props.activeCue))
);

watch(
  activeRow,
  (index) => {
    const row = panel.value?.children[index];
    if (row) {
      panel.value.scrollTop = row.offsetTop - panel.value.clientHeight * ACTIVE_ROW_POSITION;
    }
  },
  { flush: 'post' }
);
</script>

<template>
  <section
    ref="panel"
    class="play-along-lyrics"
    tabindex="0"
    :aria-label="$t('pages.playAlong.lyrics')"
  >
    <div
      v-for="(row, index) in rows"
      :key="index"
      class="play-along-lyrics-row"
      :class="{ 'is-active': index === activeRow }"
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
.play-along-lyrics-row.is-active {
  background: var(--color-region-2);
}
/* An empty line still takes a line's height. */
.play-along-lyrics-line {
  min-height: 1.4em;
}
.is-chord {
  font-weight: 700;
}
/* Same colours as the chord sounding now on the player's timeline. */
.is-now {
  background: var(--color-brand);
  box-shadow: 0 0 0 1px var(--color-brand);
  border-radius: 2px;
  color: var(--color-region);
}

@media (prefers-reduced-motion: reduce) {
  .play-along-lyrics {
    scroll-behavior: auto;
  }
}
</style>
