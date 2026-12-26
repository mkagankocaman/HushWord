import { type CompositorAnimHandle, runSpring, runWaapi } from '../card/compositorAnim';
import { prefersReducedMotion } from '../motionPrefs';

let splashProgressAnim: CompositorAnimHandle | null = null;
let splashDismissAnim: CompositorAnimHandle | null = null;
let splashLeftCardAnim: CompositorAnimHandle | null = null;
let splashRightCardAnim: CompositorAnimHandle | null = null;
let splashFrontCardAnim: CompositorAnimHandle | null = null;
let splashDismissTimer: number | null = null;
let splashFanStarted = false;

function stopSplashDeckAnimations(): void {
  splashLeftCardAnim?.stop();
  splashLeftCardAnim = null;
  splashRightCardAnim?.stop();
  splashRightCardAnim = null;
  splashFrontCardAnim?.stop();
  splashFrontCardAnim = null;
}

function startSplashDeckFan(): void {
  if (splashFanStarted) return;
  const splash = document.getElementById('splash-screen');
  if (!splash || splash.classList.contains('hidden')) return;

  const leftCard = splash.querySelector<HTMLElement>('.splash-card-back-left');
  const rightCard = splash.querySelector<HTMLElement>('.splash-card-back-right');
  const frontCard = splash.querySelector<HTMLElement>('.splash-monogram');
  if (!leftCard && !rightCard && !frontCard) return;

  splashFanStarted = true;
  stopSplashDeckAnimations();

  if (prefersReducedMotion()) {
    if (leftCard) leftCard.style.transform = 'translate3d(-24px, 5px, 0) rotate(-13deg) scale(0.92)';
    if (rightCard) rightCard.style.transform = 'translate3d(24px, 5px, 0) rotate(13deg) scale(0.92)';
    if (frontCard) frontCard.style.transform = 'translate3d(0, -2px, 0) rotate(-2deg) scale(1)';
    return;
  }

  const fanSpring = { stiffness: 260, damping: 22 };
  if (leftCard) {
    splashLeftCardAnim = runSpring(
      leftCard,
      { x: 0, y: 4, rot: -2, scale: 0.9, opacity: 0.7 },
      { x: -24, y: 5, rot: -13, scale: 0.92, opacity: 1 },
      fanSpring,
    );
  }
  if (rightCard) {
    splashRightCardAnim = runSpring(
      rightCard,
      { x: 0, y: 4, rot: 2, scale: 0.9, opacity: 0.7 },
      { x: 24, y: 5, rot: 13, scale: 0.92, opacity: 1 },
      fanSpring,
    );
  }
  if (frontCard) {
    splashFrontCardAnim = runSpring(
      frontCard,
      { x: 0, y: 6, rot: 0, scale: 0.94, opacity: 1 },
      { x: 0, y: -2, rot: -2, scale: 1, opacity: 1 },
      { stiffness: 300, damping: 24 },
    );
  }
}

/**
 * Reveals the splash logo, triggers the 3-card fanned deck opening,
 * and shows the progress bar once initial fonts are ready.
 */
export function revealSplashContent(): void {
  const splash = document.getElementById('splash-screen');
  const inner = splash?.querySelector('.splash-inner');
  inner?.classList.add('is-ready');
  startSplashDeckFan();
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
  stopSplashDeckAnimations();

  const splash = document.getElementById('splash-screen');
  const inner = splash?.querySelector('.splash-inner');
  inner?.classList.add('is-ready');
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

  startSplashDeckFan();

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
      stopSplashDeckAnimations();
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
        stopSplashDeckAnimations();
        splash.classList.add('hidden');
      }
    });
  }, minDelayMs);
}
