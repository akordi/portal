const ENTITY = /&(?:[a-z]+|#\d+|#x[\da-f]+);/gi;

/**
 * Character count of the longest line of an HTML fragment, markup and
 * trailing whitespace excluded.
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
    } else if (char !== '\r') {
      current += 1;
      if (char.trim()) longest = Math.max(longest, current);
    }
  });
  return longest;
}
