import { defineStore } from 'pinia';
import { ref } from 'vue';
import akordiService from '@/services/akordiService';
import songSummary from '@/utils/songSummary';

export const PAGE_SIZE = 40;
export const SONG_LIST_SORT = {
  songListNew: 'createdDate,desc',
  songListTop: 'songTop.visitsWeekly,desc',
};

/** A whole-catalogue song list (newest or most popular), transferred like songStore. */
export default defineStore('songListStore', () => {
  const section = ref(null);
  const songs = ref([]);
  const total = ref(0);
  const page = ref(0);
  let generation = 0;

  const fetchPage = (name, number) =>
    akordiService.getSongs({ size: PAGE_SIZE, page: number, sort: SONG_LIST_SORT[name] });

  async function load(name) {
    generation += 1;
    const request = generation;
    const { data } = await fetchPage(name, 0);
    if (request !== generation) return;
    section.value = name;
    songs.value = data.content.map(songSummary);
    total.value = data.totalElements;
    page.value = 0;
  }

  async function loadMore() {
    const request = generation;
    const { data } = await fetchPage(section.value, page.value + 1);
    if (request !== generation) return;
    page.value += 1;
    songs.value = [...songs.value, ...data.content.map(songSummary)];
    total.value = data.totalElements;
  }

  /** Forget the list, so the next visit loads a current one. */
  function clear() {
    generation += 1;
    section.value = null;
    songs.value = [];
    total.value = 0;
  }

  return { section, songs, total, page, load, loadMore, clear };
});
