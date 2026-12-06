const TAG = /<[^>]*>/g;
const ENTITY = /&(?:[a-z]+|#\d+|#x[\da-f]+);/gi;

/** Character count of the longest line of an HTML fragment, markup excluded. */
export default function longestLineLength(html) {
  const text = (html ?? '').replace(TAG, '').replace(ENTITY, ' ');
  return Math.max(0, ...text.split(/\r?\n/).map((line) => [...line].length));
}
