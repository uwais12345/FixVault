export const TOKEN_STORAGE_KEY = 'fixvault_token';

export function getUserId(user) {
  return user?.id || user?._id || '';
}

export function getAuthorId(author) {
  if (!author) return '';
  if (typeof author === 'string') return author;
  return author._id || author.id || '';
}

export function getAuthorName(author) {
  if (author && typeof author === 'object' && author.name) {
    return author.name;
  }
  return 'Developer';
}

export function getUserInitials(name) {
  if (typeof name !== 'string' || !name.trim()) {
    return 'FV';
  }
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getSafeRedirectPath(candidate, fallback = '/dashboard') {
  if (typeof candidate !== 'string') {
    return fallback;
  }

  const trimmed = candidate.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    /[\\\r\n\t]/.test(trimmed)
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, 'http://fixvault.local');
    if (parsed.origin !== 'http://fixvault.local') {
      return fallback;
    }
    if (parsed.pathname === '/login' || parsed.pathname === '/register') {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
