import { type CompositorAnimHandle, runWaapi } from '../card/compositorAnim';
import { prefersReducedMotion } from '../motionPrefs';

let splashProgressAnim: CompositorAnimHandle | null = null;
let splashDismissAnim: CompositorAnimHandle | null = null;
let splashDismissTimer: number | null = null;

/**
 * Reveals the splash logo and progress bar once initial fonts are ready.
 */
export function revealSplashContent(): void {
  const splash = document.getElementById('splash-screen');
  const inner = splash?.querySelector('.splash-inner');
  inner?.classList.add('is-ready');
}

/**
 * Immediately cancels splash animations/timers and hides the splash overlay
 * (used when recovering directly into an active match on reload).
 */
export function hideSplashImmediately(): void {
  if (splashDismissTimer !== null) {
    window.clearTimeout(splashDismissTimer);
    splashDismissTimer = null;
  }

  splashProgressAnim?.stop();
  splashProgressAnim = null;
  splashDismissAnim?.stop();
  splashDismissAnim = null;

  revealSplashContent();

  const splash = document.getElementById('splash-screen');
  if (!splash) return;
  splash.style.pointerEvents = 'none';
  splash.classList.add('hidden');
}

/**
 * Animates the splash screen progress bar and smoothly dismisses it once ready.
 */
export function startSplashProgress(): void {
  const fill = document.getElementById('splash-bar-fill');
  if (!fill) return;

  splashProgressAnim?.stop();
  splashProgressAnim = null;

  if (prefersReducedMotion()) {
    fill.style.transform = 'scaleX(1)';
    return;
  }

  splashProgressAnim = runWaapi(
    fill,
    [
      { transform: 'scaleX(0)' },
      { transform: 'scaleX(0.85)' },
      { transform: 'scaleX(1)' },
    ],
    { duration: 1050, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'forwards' },
  );
}

export function dismissSplash(minDelayMs = 900): void {
  const splash = document.getElementById('splash-screen');
  if (!splash || splash.classList.contains('hidden')) return;

  if (splashDismissTimer !== null) {
    window.clearTimeout(splashDismissTimer);
    splashDismissTimer = null;
  }

  splashDismissTimer = window.setTimeout(() => {
    splashDismissTimer = null;
    splash.style.pointerEvents = 'none';
    splashDismissAnim?.stop();
    splashDismissAnim = null;

    if (prefersReducedMotion()) {
      splashProgressAnim?.stop();
      splashProgressAnim = null;
      splash.classList.add('hidden');
      return;
    }

    const anim = runWaapi(
      splash,
      [
        { opacity: 1, transform: 'scale(1)' },
        { opacity: 0, transform: 'scale(1.02)' },
      ],
      { duration: 320, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'forwards' },
    );
    splashDismissAnim = anim;

    void anim.finished.then(() => {
      if (splashDismissAnim === anim) {
        splashDismissAnim = null;
        splashProgressAnim?.stop();
        splashProgressAnim = null;
        splash.classList.add('hidden');
      }
    });
  }, minDelayMs);
}
