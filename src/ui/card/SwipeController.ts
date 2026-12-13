import { animate } from 'motion';
import type { EdgeGlow } from './EdgeGlow';
import {
  RUBBER_BAND_LIMIT,
  SWIPE_VEL_THRESHOLD,
  type CommitDir,
  computeTilt,
  getActiveEdge,
  glowIntensity,
  resolveSwipe,
  rubberBand,
} from './swipeMath';

export type RunningAnimation = ReturnType<typeof animate>;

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

/** Runs `cb` when a motion animation finishes or is stopped, swallowing WAAPI AbortErrors. */
export function onAnimSettled(anim: RunningAnimation, cb: () => void): void {
  void Promise.resolve(anim.finished).then(cb, cb);
}

interface PointerSample {
  x: number;
  y: number;
  t: number;
}

const VELOCITY_WINDOW_MS = 80;
const STALE_POINTER_MS = 100;

/** Checks whether the user prefers reduced motion. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Animates a card flying off-screen along its direction/velocity vector,
 * or performing a subtle fade-slide when reduced motion is enabled.
 */
export function animateCardFlyOff(
  cardEl: HTMLElement,
  dir: CommitDir,
  from: { x: number; y: number; rot: number },
  vel: { vx: number; vy: number },
  onDone: () => void,
): RunningAnimation {
  cardEl.classList.add('is-exiting');
  cardEl.style.willChange = 'transform, opacity';

  let anim: RunningAnimation;

  if (prefersReducedMotion()) {
    const tx = dir === 'correct' ? 40 : dir === 'forbidden' ? -40 : 0;
    const ty = dir === 'pass' ? -30 : 0;
    anim = animate(
      cardEl,
      {
        x: [from.x, from.x + tx],
        y: [from.y, from.y + ty],
        opacity: [1, 0],
      },
      { duration: 0.16, ease: 'easeOut' },
    );
  } else {
    const vw = window.innerWidth || 420;
    const vh = window.innerHeight || 760;
    const rect = cardEl.getBoundingClientRect();
    const cw = rect.width || 320;
    const ch = rect.height || 440;

    let targetX = from.x;
    let targetY = from.y;
    let targetRot = from.rot;

    if (dir === 'correct') {
      const boost = Math.min(220, Math.abs(vel.vx) * 140);
      targetX = Math.max(vw * 0.95, cw * 1.45) + 120 + boost;
      targetY = from.y + Math.max(-220, Math.min(220, vel.vy * 180)) - 14;
      targetRot = Math.min(26, Math.max(13, from.rot + 12));
    } else if (dir === 'forbidden') {
      const boost = Math.min(220, Math.abs(vel.vx) * 140);
      targetX = -(Math.max(vw * 0.95, cw * 1.45) + 120 + boost);
      targetY = from.y + Math.max(-220, Math.min(220, vel.vy * 180)) - 14;
      targetRot = Math.max(-26, Math.min(-13, from.rot - 12));
    } else {
      // Pass flies upward by default unless dragged/flicked downward.
      const signY = from.y !== 0 ? Math.sign(from.y) : vel.vy !== 0 ? Math.sign(vel.vy) : -1;
      const boost = Math.min(220, Math.abs(vel.vy) * 140);
      targetX = from.x + Math.max(-160, Math.min(160, vel.vx * 160));
      targetY = signY * (Math.max(vh * 0.85, ch * 1.35) + 120 + boost);
      targetRot = from.rot + (from.x >= 0 ? 5 : -5);
    }

    const axisVel = dir === 'pass' ? Math.abs(vel.vy) : Math.abs(vel.vx);
    const duration = Math.max(0.2, Math.min(0.32, 0.31 - axisVel * 0.05));

    anim = animate(
      cardEl,
      {
        x: [from.x, targetX],
        y: [from.y, targetY],
        rotate: [from.rot, targetRot],
        opacity: [1, 0.85],
      },
      { duration, ease: [0.22, 1, 0.36, 1] },
    );
  }

  onAnimSettled(anim, () => {
    cardEl.style.willChange = '';
    onDone();
  });

  return anim;
}

/**
 * Pointer-driven 2D card drag & swipe physics controller.
 * Uses Pointer Events + setPointerCapture and rAF-batched transform writes.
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

    const anim = prefersReducedMotion()
      ? animate(
          el,
          { x: [fromX, 0], y: [fromY, 0], rotate: [fromRot, 0] },
          { duration: 0.14, ease: 'easeOut' },
        )
      : animate(
          el,
          { x: [fromX, 0], y: [fromY, 0], rotate: [fromRot, 0] },
          { type: 'spring', stiffness: 500, damping: 32 },
        );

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
