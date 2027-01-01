import http from '@/services/httpAnon';

const serviceUrl = '';
let abortController = null;
export default {
  parseUrl(url) {
    const match = /\d+/.exec(url);
    return match ? +match[0] : null;
  },

  getArtist(id) {
    return http(serviceUrl).get(`/api/v2/artists/${id}`);
  },

  getArtists(params) {
    return http(serviceUrl).get('/api/v2/artists', { params });
  },

  getArtistLetters() {
    return http(serviceUrl).get('/api/v2/artists/letters');
  },

  getTags(params) {
    return http(serviceUrl).get('/api/v2/tags', { params });
  },

  getTag(id) {
    return http(serviceUrl).get(`/api/v2/tags/${id}`);
  },

  getFeaturedTags() {
    return http(serviceUrl).get('/api/v2/tags/featured');
  },

  getSongs(params) {
    return http(serviceUrl).get('/api/v2/songs', { params });
  },

  getSong(id) {
    return http(serviceUrl).get(`/api/v2/songs/${id}`);
  },

  saveEdit(item) {
    return http(serviceUrl).post('/api/v2/edits', item);
  },

  searchArtist(query) {
    return http(serviceUrl).get('/api/v2/artists', { params: { titleStartsWith: query } });
  },

  quickSearch(q, params, signal) {
    return http(serviceUrl).get('/api/v2/search', { params: { ...params, q }, signal });
  },

  search(q, params) {
    if (abortController) {
      abortController.abort();
    }
    abortController = new AbortController();

    const searchParams = { ...params, q };

    return http(serviceUrl).get('/api/v2/search', {
      params: searchParams,
      signal: abortController.signal,
    });
  },
};
