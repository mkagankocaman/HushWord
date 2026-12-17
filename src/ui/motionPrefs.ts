let reducedMotionQuery: MediaQueryList | null = null;
let cachedReducedMotion = false;

function ensureMotionQuery(): MediaQueryList | null {
  if (reducedMotionQuery) return reducedMotionQuery;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return null;
  }

  const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!mql) return null;

  reducedMotionQuery = mql;
  cachedReducedMotion = Boolean(mql.matches);

  const onChange = (event: MediaQueryListEvent): void => {
    cachedReducedMotion = Boolean(event.matches);
  };

  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', onChange);
  } else if (typeof mql.addListener === 'function') {
    // Fallback for older WebKit/Safari MediaQueryList implementations
    mql.addListener(onChange);
  }

  return reducedMotionQuery;
}

/**
 * Returns whether the user prefers reduced motion using a single cached
 * `MediaQueryList` updated live via its `change` listener.
 */
export function prefersReducedMotion(): boolean {
  if (!reducedMotionQuery) {
    ensureMotionQuery();
  }
  return cachedReducedMotion;
}
