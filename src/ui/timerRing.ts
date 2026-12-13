const DEFAULT_TIMER_PATH_LENGTH = 228;

/**
 * Continuous linear SVG perimeter countdown ring powered by a single WAAPI animation.
 * Eliminates 1-second stepping and freezes at the exact sub-second pixel on pause.
 */
export class TimerRing {
  private readonly rectEl: SVGGeometryElement;
  private pathLength = DEFAULT_TIMER_PATH_LENGTH;
  private measured = false;
  private animation: Animation | null = null;

  constructor(rectEl: SVGGeometryElement) {
    this.rectEl = rectEl;
  }

  /**
   * Computes the SVG geometry perimeter (with safe fallback 228) and applies strokeDasharray.
   */
  measure(): number {
    let length = DEFAULT_TIMER_PATH_LENGTH;
    try {
      const measuredLength = this.rectEl.getTotalLength();
      if (Number.isFinite(measuredLength) && measuredLength > 0) {
        length = measuredLength;
      }
    } catch {
      // Fallback to default approximate perimeter when detached or unrendered
    }

    this.pathLength = length;
    this.measured = true;
    this.rectEl.style.strokeDasharray = String(this.pathLength);
    return this.pathLength;
  }

  /**
   * Starts a single continuous linear WAAPI animation draining from remainingMs/totalMs to 0.
   */
  start(remainingMs: number, totalMs: number): void {
    if (remainingMs === Infinity || totalMs === Infinity) {
      this.setInfinite();
      return;
    }

    this.cancelAnimation();
    if (!this.measured || this.pathLength <= 0) {
      this.measure();
    }

    const safeRemaining = Number.isFinite(remainingMs) ? Math.max(0, remainingMs) : 0;
    const startProgress =
      Number.isFinite(totalMs) && totalMs > 0
        ? Math.max(0, Math.min(1, safeRemaining / totalMs))
        : 0;
    const startOffset = this.pathLength * (1 - startProgress);

    if (safeRemaining <= 0) {
      this.rectEl.style.strokeDashoffset = String(this.pathLength);
      return;
    }

    this.rectEl.style.strokeDashoffset = String(startOffset);

    if (typeof this.rectEl.animate !== 'function') {
      return;
    }

    this.animation = this.rectEl.animate(
      [
        { strokeDashoffset: startOffset },
        { strokeDashoffset: this.pathLength },
      ],
      {
        duration: Math.max(1, safeRemaining),
        easing: 'linear',
        fill: 'forwards',
      },
    );
  }

  /**
   * Freezes the active WAAPI animation in-place at its exact sub-second pixel.
   */
  pause(): void {
    if (
      this.animation &&
      this.animation.playState !== 'paused' &&
      this.animation.playState !== 'idle'
    ) {
      this.animation.pause();
    }
  }

  /**
   * Resumes a paused WAAPI animation from its frozen position.
   */
  resume(): void {
    if (this.animation && this.animation.playState === 'paused') {
      this.animation.play();
    }
  }

  /**
   * Displays a full static border for Infinite Turn Duration mode.
   */
  setInfinite(): void {
    this.cancelAnimation();
    this.rectEl.style.strokeDashoffset = '0';
  }

  /**
   * Cancels any running animation and resets the ring to full perimeter.
   */
  reset(): void {
    this.cancelAnimation();
    this.rectEl.style.strokeDashoffset = '0';
  }

  /**
   * Cleans up any active WAAPI animation handle.
   */
  destroy(): void {
    this.cancelAnimation();
  }

  private cancelAnimation(): void {
    if (!this.animation) return;
    try {
      this.animation.cancel();
    } catch {
      // Ignore cancellation errors on detached/mocked nodes
    }
    this.animation = null;
  }
}
