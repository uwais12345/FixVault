export const VALIDATION_LIMITS = {
  NAME_MAX: 100,
  PASSWORD_MIN: 8,
  PASSWORD_MAX: 72,
  TITLE_MAX: 160,
  TEXT_MAX: 10000,
  SEARCH_MAX: 200,
  COMMENT_MAX: 1000,
};

export function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function parseTagsInput(rawTags) {
  if (typeof rawTags !== 'string') return [];
  const seen = new Set();
  const result = [];
  for (const part of rawTags.split(',')) {
    const trimmed = part.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}
