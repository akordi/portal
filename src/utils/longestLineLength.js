const ENTITY = /&(?:[a-z]+|#\d+|#x[\da-f]+);/gi;
// Must match the lyrics sheet's CSS tab-size.
const TAB_SIZE = 8;

/**
 * Column count of the longest line of an HTML fragment, markup and trailing
 * whitespace excluded. A tab advances to the next tab stop, as it renders.
 */
export default function longestLineLength(html) {
  let longest = 0;
  let current = 0;
  let inTag = false;
  [...(html ?? '').replace(ENTITY, 'x')].forEach((char) => {
    if (char === '\n') {
      current = 0;
    } else if (inTag) {
      inTag = char !== '>';
    } else if (char === '<') {
      inTag = true;
    } else if (char === '\t') {
      current += TAB_SIZE - (current % TAB_SIZE);
    } else if (char !== '\r') {
      current += 1;
      if (char.trim()) longest = Math.max(longest, current);
    }
  });
  return longest;
}
