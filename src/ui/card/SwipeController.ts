import {
  type CompositorAnimHandle,
  buildSpringKeyframes,
  combineHandles,
  estimateSpringDurationMs,
  formatTransform,
  runWaapi,
} from './compositorAnim';
import type { EdgeGlow } from './EdgeGlow';
import {
  REDUCED_MOTION_EXIT_MS,
  RUBBER_BAND_LIMIT,
  SWIPE_VEL_THRESHOLD,
  type CardSize,
  type CommitDir,
  computeExitVector,
  computeTilt,
  getActiveEdge,
  glowIntensity,
  resolveSwipe,
  rubberBand,
} from './swipeMath';

export type RunningAnimation = CompositorAnimHandle;

export interface SwipeVisualState {
  dir: CommitDir | 'no-pass' | null;
  intensity: number;
  crossed: boolean;
}

export interface SwipeControllerOptions {
  edgeGlow: EdgeGlow;
  canInteract: () => boolean;
  canPass: () => boolean;
  onDragStart?: () => void;
  onVisualUpdate: (cardEl: HTMLElement, state: SwipeVisualState) => void;
  onThresholdCross?: (dir: CommitDir) => void;
  onNoPassAttempt?: () => void;
  onCommitFlyOut: (
    cardEl: HTMLElement,
    dir: CommitDir,
    from: { x: number; y: number; rot: number },
    velocity: { vx: number; vy: number },
  ) => void;
}

/** Runs `cb` when a compositor animation finishes or is stopped, swallowing WAAPI AbortErrors. */
export function onAnimSettled(anim: RunningAnimation, cb: () => void): void {
  void anim.finished.then(cb, cb);
}

interface PointerSample {
  x: number;
  y: number;
  t: number;
}

const VELOCITY_WINDOW_MS = 80;
const STALE_POINTER_MS = 100;
const SPRING_BACK_CONFIG = { stiffness: 340, damping: 28 } as const;

/** Checks whether the user prefers reduced motion. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Animates a card flying completely off-screen along its exit vector inside the unclipped
 * body-level fly-layer using pure browser-native WAAPI on the GPU compositor thread.
 * Holds full opacity for 72% of flight and fades cleanly over the last 28%.
 * Falls back to a brief fade-slide (<=150ms) when reduced motion is preferred.
 */
export function animateCardFlyOff(
  cardEl: HTMLElement,
  dir: CommitDir,
  from: { x: number; y: number; rot: number },
  vel: { vx: number; vy: number },
  cardSize: CardSize,
  onDone: () => void,
): RunningAnimation {
  cardEl.classList.add('is-exiting');
  cardEl.style.willChange = 'transform, opacity';

  let anim: RunningAnimation;

  if (prefersReducedMotion()) {
    const tx = dir === 'correct' ? 40 : dir === 'forbidden' ? -40 : 0;
    const signY = from.y !== 0 ? Math.sign(from.y) : vel.vy !== 0 ? Math.sign(vel.vy) : -1;
    const ty = dir === 'pass' ? signY * 32 : 0;
    anim = runWaapi(
      cardEl,
      [
        { transform: formatTransform({ ...from, scale: 1 }), opacity: 1 },
        {
          transform: formatTransform({ x: from.x + tx, y: from.y + ty, rot: from.rot, scale: 1 }),
          opacity: 0,
        },
      ],
      { duration: REDUCED_MOTION_EXIT_MS, easing: 'ease-out', fill: 'forwards' },
    );
  } else {
    const exit = computeExitVector(
      dir,
      from,
      vel,
      { width: window.innerWidth || 420, height: window.innerHeight || 760 },
      cardSize,
    );
    const durationMs = Math.round(exit.duration * 1000);

    // Separate transform & opacity WAAPI tracks keep organic deceleration across 100% of flight
    // while holding opacity at 1 until 72% and fading linearly to 0 over the final 28%.
    const moveAnim = runWaapi(
      cardEl,
      [
        { transform: formatTransform({ x: from.x, y: from.y, rot: from.rot, scale: 1 }) },
        {
          transform: formatTransform({
            x: exit.targetX,
            y: exit.targetY,
            rot: exit.targetRot,
            scale: 1,
          }),
        },
      ],
      { duration: durationMs, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
    );

    const fadeAnim = runWaapi(
      cardEl,
      [
        { opacity: 1, offset: 0 },
        { opacity: 1, offset: 0.72 },
        { opacity: 0, offset: 1 },
      ],
      { duration: durationMs, easing: 'linear', fill: 'forwards' },
    );

    anim = combineHandles([moveAnim, fadeAnim]);
  }

  onAnimSettled(anim, () => {
    cardEl.style.willChange = '';
    onDone();
  });

  return anim;
}

/**
 * Pointer-driven 2D card drag & swipe physics controller.
 * Uses Pointer Events + setPointerCapture and rAF-batched transform writes,
 * handing release animations directly to GPU-composited WAAPI.
 */
export class SwipeController {
  private readonly options: SwipeControllerOptions;
  private cardEl: HTMLElement | null = null;
  private activePointerId: number | null = null;
  private dragging = false;

  private startX = 0;
  private startY = 0;
  private baseX = 0;
  private baseY = 0;
  private rawDx = 0;
  private rawDy = 0;
  private renderDx = 0;
  private renderDy = 0;
  private renderRot = 0;
  private cardWidth = 320;
  private cardHeight = 440;

  private samples: PointerSample[] = [];
  private rafId: number | null = null;
  private springAnim: RunningAnimation | null = null;
  private lastCrossedDir: CommitDir | null = null;

  constructor(options: SwipeControllerOptions) {
    this.options = options;
  }

  /** Attaches pointer listeners to the active top card element. */
  attach(cardEl: HTMLElement): void {
    this.detach();
    this.cardEl = cardEl;
    cardEl.addEventListener('pointerdown', this.handlePointerDown);
    cardEl.addEventListener('pointermove', this.handlePointerMove);
    cardEl.addEventListener('pointerup', this.handlePointerUp);
    cardEl.addEventListener('pointercancel', this.handlePointerCancel);
  }

  /** Detaches pointer listeners without mutating an exiting card's animation. */
  detach(): void {
    this.cancelRaf();
    if (this.springAnim) {
      this.springAnim.stop();
      this.springAnim = null;
    }
    if (this.cardEl) {
      const el = this.cardEl;
      if (this.activePointerId !== null) {
        try {
          el.releasePointerCapture(this.activePointerId);
        } catch {
          // Ignore if capture was already released.
        }
      }
      el.removeEventListener('pointerdown', this.handlePointerDown);
      el.removeEventListener('pointermove', this.handlePointerMove);
      el.removeEventListener('pointerup', this.handlePointerUp);
      el.removeEventListener('pointercancel', this.handlePointerCancel);
      el.classList.remove('is-dragging');
      this.cardEl = null;
    }
    this.dragging = false;
    this.activePointerId = null;
    this.lastCrossedDir = null;
    this.samples = [];
  }

  /** Cancels any active drag and springs the card cleanly back to center. */
  reset(): void {
    if (!this.cardEl) return;
    const el = this.cardEl;
    const wasDragging = this.dragging;
    this.cancelRaf();

    if (this.activePointerId !== null) {
      try {
        el.releasePointerCapture(this.activePointerId);
      } catch {
        // Ignore if capture was already released.
      }
    }

    this.dragging = false;
    this.activePointerId = null;
    this.lastCrossedDir = null;
    this.samples = [];

    this.options.edgeGlow.clear();
    this.options.onVisualUpdate(el, { dir: null, intensity: 0, crossed: false });

    if (wasDragging || this.renderDx !== 0 || this.renderDy !== 0 || this.renderRot !== 0) {
      this.springBack(el);
    } else {
      el.classList.remove('is-dragging');
      el.style.willChange = '';
    }
  }

  private readonly handlePointerDown = (e: PointerEvent): void => {
    const el = this.cardEl;
    if (!el || this.dragging || this.activePointerId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    // Never intercept clicks on interactive controls inside the card (e.g. Undo button).
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, [data-no-drag]')) return;

    if (!this.options.canInteract()) return;

    this.options.onDragStart?.();

    // If catching the card mid-spring-back, read its current matrix offset for a seamless grab.
    this.baseX = 0;
    this.baseY = 0;
    if (this.springAnim) {
      const current = this.readCurrentOffset(el);
      this.baseX = current.x;
      this.baseY = current.y;
      this.springAnim.stop();
      this.springAnim = null;
    }

    const rect = el.getBoundingClientRect();
    this.cardWidth = rect.width > 0 ? rect.width : 320;
    this.cardHeight = rect.height > 0 ? rect.height : 440;

    this.activePointerId = e.pointerId;
    this.dragging = true;
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.rawDx = this.baseX;
    this.rawDy = this.baseY;
    this.renderDx = this.baseX;
    this.renderDy = this.baseY;
    this.renderRot = computeTilt(this.baseX);
    this.lastCrossedDir = null;

    const now = this.getTimestamp(e);
    this.samples = [{ x: e.clientX, y: e.clientY, t: now }];

    el.classList.add('is-dragging');
    el.style.willChange = 'transform';

    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic or non-capturable pointer events can safely skip capture.
    }
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (!this.dragging || e.pointerId !== this.activePointerId || !this.cardEl) return;

    // If interaction was locked mid-drag (e.g. timer expired or pause triggered), abort cleanly.
    if (!this.options.canInteract()) {
      this.reset();
      return;
    }

    this.rawDx = this.baseX + (e.clientX - this.startX);
    this.rawDy = this.baseY + (e.clientY - this.startY);
    this.recordSample(e.clientX, e.clientY, this.getTimestamp(e));

    if (this.rafId === null) {
      this.rafId = window.requestAnimationFrame(this.renderDragFrame);
    }
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (!this.dragging || e.pointerId !== this.activePointerId || !this.cardEl) return;

    // Abort safely if interaction was locked (e.g. paused or turn ended) while holding the card.
    if (!this.options.canInteract()) {
      this.reset();
      return;
    }

    const el = this.cardEl;
    const now = this.getTimestamp(e);
    this.rawDx = this.baseX + (e.clientX - this.startX);
    this.rawDy = this.baseY + (e.clientY - this.startY);
    this.recordSample(e.clientX, e.clientY, now);

    this.cancelRaf();
    this.dragging = false;
    this.activePointerId = null;

    try {
      el.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture was already released.
    }

    const passAllowed = this.options.canPass();
    this.computeVisualCoords(passAllowed);

    const { vx, vy } = this.computeVelocity(now);
    const decision = resolveSwipe(
      this.rawDx,
      this.rawDy,
      vx,
      vy,
      this.cardWidth,
      this.cardHeight,
      passAllowed,
    );

    if (decision !== null) {
      const from = { x: this.renderDx, y: this.renderDy, rot: this.renderRot };
      this.options.onVisualUpdate(el, { dir: decision, intensity: 1, crossed: true });
      this.options.edgeGlow.clear();
      this.detach();
      this.options.onCommitFlyOut(el, decision, from, { vx, vy });
      return;
    }

    // Check if the player attempted a meaningful vertical pass when passes are exhausted.
    const isVertical = Math.abs(this.rawDy) > Math.abs(this.rawDx);
    const minPull = Math.min(48, this.cardHeight * 0.14);
    const attemptedBlockedPass =
      !passAllowed &&
      isVertical &&
      (Math.abs(this.rawDy) >= minPull || Math.abs(vy) >= SWIPE_VEL_THRESHOLD);

    this.lastCrossedDir = null;
    this.options.edgeGlow.clear();
    this.options.onVisualUpdate(el, { dir: null, intensity: 0, crossed: false });
    this.springBack(el);

    if (attemptedBlockedPass) {
      this.options.onNoPassAttempt?.();
    }
  };

  private readonly handlePointerCancel = (e: PointerEvent): void => {
    if (!this.dragging || e.pointerId !== this.activePointerId) return;
    this.reset();
  };

  private readonly renderDragFrame = (): void => {
    this.rafId = null;
    const el = this.cardEl;
    if (!el || !this.dragging) return;

    const passAllowed = this.options.canPass();
    this.computeVisualCoords(passAllowed);

    el.style.transform = `translate3d(${this.renderDx.toFixed(2)}px, ${this.renderDy.toFixed(2)}px, 0) rotate(${this.renderRot.toFixed(2)}deg)`;

    const edge = getActiveEdge(this.rawDx, this.rawDy);
    if (edge === null) {
      this.options.edgeGlow.update(null, 0, false);
      this.options.onVisualUpdate(el, { dir: null, intensity: 0, crossed: false });
      this.lastCrossedDir = null;
      return;
    }

    if (edge === 'right' || edge === 'left') {
      const dir: CommitDir = edge === 'right' ? 'correct' : 'forbidden';
      const intensity = glowIntensity(this.rawDx, this.cardWidth);
      const crossed = intensity >= 1;

      this.options.edgeGlow.update(edge, intensity, false);
      this.options.onVisualUpdate(el, { dir, intensity, crossed });

      if (crossed && this.lastCrossedDir !== dir) {
        this.lastCrossedDir = dir;
        this.options.onThresholdCross?.(dir);
      } else if (!crossed) {
        this.lastCrossedDir = null;
      }
      return;
    }

    // Vertical drag: top or bottom edge
    const intensity = glowIntensity(this.rawDy, this.cardHeight);
    if (passAllowed) {
      const crossed = intensity >= 1;
      this.options.edgeGlow.update(edge, intensity, false);
      this.options.onVisualUpdate(el, { dir: 'pass', intensity, crossed });

      if (crossed && this.lastCrossedDir !== 'pass') {
        this.lastCrossedDir = 'pass';
        this.options.onThresholdCross?.('pass');
      } else if (!crossed) {
        this.lastCrossedDir = null;
      }
    } else {
      // Suppress amber glow and show a muted "no pass" indicator on the card.
      this.options.edgeGlow.update(edge, 0, true);
      const showIndicator = intensity >= 0.35;
      this.options.onVisualUpdate(el, {
        dir: showIndicator ? 'no-pass' : null,
        intensity: showIndicator ? intensity : 0,
        crossed: intensity >= 0.75,
      });
      this.lastCrossedDir = null;
    }
  };

  private computeVisualCoords(passAllowed: boolean): void {
    const isVertical = Math.abs(this.rawDy) > Math.abs(this.rawDx);
    if (isVertical && !passAllowed) {
      this.renderDx = this.rawDx;
      this.renderDy = rubberBand(this.rawDy, RUBBER_BAND_LIMIT);
    } else {
      this.renderDx = this.rawDx;
      this.renderDy = this.rawDy;
    }
    this.renderRot = computeTilt(this.renderDx);
  }

  private springBack(el: HTMLElement): void {
    if (this.springAnim) {
      this.springAnim.stop();
      this.springAnim = null;
    }

    const fromX = this.renderDx;
    const fromY = this.renderDy;
    const fromRot = this.renderRot;
    this.renderDx = 0;
    this.renderDy = 0;
    this.renderRot = 0;
    this.rawDx = 0;
    this.rawDy = 0;
    this.baseX = 0;
    this.baseY = 0;

    el.classList.remove('is-dragging');
    // Reset inline transform so `fill: 'none'` lands cleanly at CSS rest with zero lingering effect.
    el.style.transform = '';

    let anim: RunningAnimation;
    if (prefersReducedMotion()) {
      anim = runWaapi(
        el,
        [
          { transform: formatTransform({ x: fromX, y: fromY, rot: fromRot, scale: 1 }) },
          { transform: formatTransform({ x: 0, y: 0, rot: 0, scale: 1 }) },
        ],
        { duration: 140, easing: 'ease-out', fill: 'none' },
      );
    } else {
      const durationMs = estimateSpringDurationMs(SPRING_BACK_CONFIG);
      const keyframes = buildSpringKeyframes(
        { x: fromX, y: fromY, rot: fromRot, scale: 1 },
        { x: 0, y: 0, rot: 0, scale: 1 },
        { ...SPRING_BACK_CONFIG, durationMs },
      );
      anim = runWaapi(el, keyframes, { duration: durationMs, easing: 'linear', fill: 'none' });
    }

    this.springAnim = anim;
    onAnimSettled(anim, () => {
      if (this.springAnim === anim) {
        this.springAnim = null;
        el.style.transform = '';
        el.style.willChange = '';
      }
    });
  }

  private recordSample(x: number, y: number, t: number): void {
    this.samples.push({ x, y, t });
    const cutoff = t - VELOCITY_WINDOW_MS;
    // Keep one sample just before the cutoff when available for stable velocity interpolation.
    while (this.samples.length > 2 && this.samples[1].t < cutoff) {
      this.samples.shift();
    }
  }

  private computeVelocity(releaseTime: number): { vx: number; vy: number } {
    if (this.samples.length < 2) return { vx: 0, vy: 0 };
    const latest = this.samples[this.samples.length - 1];
    if (releaseTime - latest.t > STALE_POINTER_MS) {
      return { vx: 0, vy: 0 };
    }

    // Pick the oldest sample within ~80ms of the latest sample.
    let oldest = this.samples[0];
    for (let i = this.samples.length - 2; i >= 0; i--) {
      oldest = this.samples[i];
      if (latest.t - oldest.t >= VELOCITY_WINDOW_MS) {
        break;
      }
    }

    const dt = latest.t - oldest.t;
    if (dt < 8) return { vx: 0, vy: 0 };
    return {
      vx: (latest.x - oldest.x) / dt,
      vy: (latest.y - oldest.y) / dt,
    };
  }

  private readCurrentOffset(el: HTMLElement): { x: number; y: number } {
    try {
      const transform = window.getComputedStyle(el).transform;
      if (!transform || transform === 'none') return { x: 0, y: 0 };
      const matrix = new DOMMatrixReadOnly(transform);
      return { x: matrix.m41, y: matrix.m42 };
    } catch {
      return { x: 0, y: 0 };
    }
  }

  private getTimestamp(e: PointerEvent): number {
    return typeof e.timeStamp === 'number' && e.timeStamp > 0 ? e.timeStamp : performance.now();
  }

  private cancelRaf(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
