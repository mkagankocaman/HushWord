import { animate } from 'motion';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Animates the splash screen progress bar and smoothly dismisses it once ready.
 */
export function startSplashProgress(): void {
  const fill = document.getElementById('splash-bar-fill');
  if (!fill) return;

  if (prefersReducedMotion()) {
    fill.style.transform = 'scaleX(1)';
    return;
  }

  animate(
    fill,
    { scaleX: [0, 0.85, 1] },
    { duration: 1.05, ease: [0.2, 0.8, 0.2, 1] },
  );
}

export function dismissSplash(minDelayMs = 900): void {
  const splash = document.getElementById('splash-screen');
  if (!splash || splash.classList.contains('hidden')) return;

  window.setTimeout(() => {
    splash.style.pointerEvents = 'none';

    if (prefersReducedMotion()) {
      splash.classList.add('hidden');
      return;
    }

    const controls = animate(
      splash,
      { opacity: [1, 0], scale: [1, 1.02] },
      { duration: 0.32, ease: [0.2, 0.8, 0.2, 1] },
    );
    controls.finished.then(() => {
      splash.classList.add('hidden');
    }).catch(() => {
      splash.classList.add('hidden');
    });
  }, minDelayMs);
}
