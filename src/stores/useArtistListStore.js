import { defineStore } from 'pinia';
import { ref } from 'vue';
import akordiService from '@/services/akordiService';

export const PAGE_SIZE = 200;

const artistSummary = ({ id, title, url, songCount }) => ({ id, title, url, songCount });

/** The artist catalogue under one letter, transferred like songStore. */
export default defineStore('artistListStore', () => {
  const letters = ref([]);
  const letter = ref(null);
  const artists = ref([]);
  const total = ref(0);
  const page = ref(0);
  let generation = 0;

  const fetchPage = (value, number) =>
    akordiService.getArtists({ size: PAGE_SIZE, page: number, letter: value, sort: 'title,asc' });

  async function loadLetters() {
    if (letters.value.length) return;
    try {
      const { data } = await akordiService.getArtistLetters();
      letters.value = data.map((value) => value.toLowerCase());
    } catch {
      // The list itself still works without the other letters.
    }
  }

  async function load(value) {
    generation += 1;
    const request = generation;
    const [{ data }] = await Promise.all([fetchPage(value, 0), loadLetters()]);
    if (request !== generation) return;
    letter.value = value;
    artists.value = data.content.map(artistSummary);
    total.value = data.totalElements;
    page.value = 0;
  }

  async function loadMore() {
    const request = generation;
    const { data } = await fetchPage(letter.value, page.value + 1);
    if (request !== generation) return;
    page.value += 1;
    artists.value = [...artists.value, ...data.content.map(artistSummary)];
    total.value = data.totalElements;
  }

  return { letters, letter, artists, total, page, load, loadMore };
});
