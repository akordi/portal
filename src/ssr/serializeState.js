/**
 * Only these stores cross from the server to the browser. Deliberately a
 * whitelist: e.g. settingsStore is backed by localStorage via useStorage, and
 * hydrating it with the server's defaults would overwrite the visitor's own
 * saved settings.
 */
export const TRANSFERRED_STORES = [
  'songStore',
  'viewStore',
  'dashboardStore',
  'tagStore',
  'artistStore',
  'songListStore',
  'artistListStore',
  // Who is signed in, when the server asked Kratos (see session.js). The store
  // keeps its return path in sessionStorage outside its state, so that stays
  // the visitor's own.
  'authStore',
];

export function pickTransferredState(piniaState) {
  return TRANSFERRED_STORES.reduce((state, id) => {
    if (piniaState[id] !== undefined) {
      state[id] = piniaState[id];
    }
    return state;
  }, {});
}

/**
 * JSON for embedding inside an inline <script>. JSON.stringify alone is not
 * safe there: a "</script>" inside a string value (e.g. song lyrics) would end
 * the script element early and let the rest of the value run as HTML. Escaping
 * "<" (and the JS line terminators JSON allows but JS source doesn't) closes
 * that off; JSON.parse / a JS parser reads the escapes back to the same text.
 */
export function serializeState(state) {
  return JSON.stringify(state)
    .replaceAll('<', String.raw`\u003c`)
    .replaceAll('\u2028', String.raw`\u2028`)
    .replaceAll('\u2029', String.raw`\u2029`);
}
