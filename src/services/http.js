import axios from 'axios';

// Services that call http('') rely on the browser resolving a relative
// baseURL against the current page — there's no such resolution in Node, so
// SSR needs an absolute internal URL instead. Set once at SSR startup from
// config.serviceUrl (see entry-server.js); irrelevant in the browser.
let ssrBaseUrl = '';
export function setSsrApiBaseUrl(url) {
  ssrBaseUrl = url || '';
}

export function createHttp(baseUri, options) {
  return axios.create({
    baseURL: baseUri || (typeof window === 'undefined' ? ssrBaseUrl : baseUri),
    ...options,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
  });
}

export default (baseUri) => createHttp(baseUri, { withCredentials: true });
