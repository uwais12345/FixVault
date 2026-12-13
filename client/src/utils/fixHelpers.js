export const ENVIRONMENT_LABELS = {
  dev: 'Development',
  staging: 'Staging',
  prod: 'Production',
};

export const SEVERITY_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export const SEVERITY_COLORS = {
  low: '#22C55E',
  medium: '#F59E0B',
  high: '#EF4444',
};

export const ENVIRONMENT_COLORS = {
  dev: '#6366F1',
  staging: '#F59E0B',
  prod: '#22C55E',
};

export function formatEnvironmentLabel(environment) {
  return ENVIRONMENT_LABELS[environment] || environment || 'Unknown';
}

export function getUpvoteCount(fix) {
  if (typeof fix?.upvoteCount === 'number') {
    return fix.upvoteCount;
  }
  if (Array.isArray(fix?.upvotes)) {
    return fix.upvotes.length;
  }
  return 0;
}

export function hasUserUpvoted(fix, currentUserId) {
  if (!currentUserId || !Array.isArray(fix?.upvotes)) {
    return false;
  }
  return fix.upvotes.some((entry) => {
    if (typeof entry === 'string') {
      return entry === currentUserId;
    }
    return (entry?._id || entry?.id || '') === currentUserId;
  });
}

export function truncateText(value, maxLength = 160) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength).trimEnd()}...`;
}

export function extractUniqueTags(fixes) {
  if (!Array.isArray(fixes)) return [];
  const unique = new Set();
  for (const fix of fixes) {
    if (!Array.isArray(fix?.tags)) continue;
    for (const tag of fix.tags) {
      if (typeof tag === 'string') {
        const trimmed = tag.trim();
        if (trimmed) {
          unique.add(trimmed);
        }
      }
    }
  }
  return Array.from(unique).sort((a, b) => a.localeCompare(b));
}

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
