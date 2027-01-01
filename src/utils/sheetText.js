const ENTITY = /&(amp|lt|gt|quot|nbsp|#39);/g;
const ENTITY_TEXT = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };

/**
 * The text a piece of a sheet's HTML shows on screen: markup left out,
 * entities as the characters they stand for. For measuring and for rendering
 * as text, not for use as HTML.
 */
export default function sheetText(html) {
  let text = '';
  let inTag = false;
  [...html].forEach((char) => {
    if (inTag) {
      inTag = char !== '>';
    } else if (char === '<') {
      inTag = true;
    } else {
      text += char;
    }
  });
  return text.replace(ENTITY, (match, name) => ENTITY_TEXT[name]);
}
