/**
 * Lithuanian has three plural forms: 1, 21, 31 daina | 2-9, 22-29 dainos |
 * 0, 10-20, 30 dainų. Messages with any other number of forms keep
 * vue-i18n's default rule.
 */
function lithuanian(choice, choicesLength, defaultRule) {
  if (choicesLength !== 3) return defaultRule(choice, choicesLength);
  const n = Math.abs(choice);
  const teen = n % 100 >= 11 && n % 100 <= 19;
  if (n % 10 === 1 && !teen) return 0;
  if (n % 10 >= 2 && !teen) return 1;
  return 2;
}

export default { lt: lithuanian };
