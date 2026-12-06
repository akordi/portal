import { defineStore } from 'pinia';
import { ref } from 'vue';
import akordiService from '@/services/akordiService';

export default defineStore('dashboardStore', () => {
  const loaded = ref(false);
  const featuredTags = ref([]);

  async function load() {
    try {
      featuredTags.value = (await akordiService.getFeaturedTags()).data.content || [];
    } catch {
      // Optional: the home page renders fine without banners.
      featuredTags.value = [];
    }
    loaded.value = true;
  }

  return { loaded, featuredTags, load };
});
