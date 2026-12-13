import type { CommitDir, EdgeSide } from './swipeMath';

const EDGE_SIDES: readonly EdgeSide[] = ['right', 'left', 'top', 'bottom'];

/**
 * Manages the 4 viewport-fixed directional edge glow overlays.
 * Updates only GPU-composited properties (opacity and scale) and only touches
 * the active/changed edge layer during live drag to avoid redundant style writes.
 */
export class EdgeGlow {
  private readonly root: HTMLElement;
  private readonly layers: Record<EdgeSide, HTMLDivElement>;
  private flashTimer: number | null = null;
  private lastActiveEdge: EdgeSide | null = null;
  private lastIntensity = 0;
  private lastBlocked = false;

  constructor(edgeGlowRoot: HTMLElement) {
    this.root = edgeGlowRoot;
    this.root.classList.add('edge-glow-root');
    this.root.setAttribute('aria-hidden', 'true');
    this.root.textContent = '';

    const layers = {} as Record<EdgeSide, HTMLDivElement>;
    for (const side of EDGE_SIDES) {
      const el = document.createElement('div');
      el.className = `edge-glow edge-glow--${side}`;
      this.root.appendChild(el);
      layers[side] = el;
    }
    this.layers = layers;
  }

  /**
   * Updates edge illumination during live drag.
   * Only writes to the active edge (and clears the previously active edge on axis switch).
   * When blocked (e.g. vertical drag with 0 passes left), keeps amber glow suppressed.
   */
  update(activeEdge: EdgeSide | null, intensity: number, blocked = false): void {
    this.cancelFlash();

    const clamped = blocked ? 0 : Math.max(0, Math.min(1, intensity));
    const effectiveEdge = clamped > 0.01 ? activeEdge : null;
    const effectiveIntensity = effectiveEdge ? clamped : 0;

    if (
      effectiveEdge === this.lastActiveEdge &&
      Math.abs(effectiveIntensity - this.lastIntensity) < 0.004 &&
      blocked === this.lastBlocked
    ) {
      return;
    }

    if (this.lastActiveEdge && this.lastActiveEdge !== effectiveEdge) {
      this.resetLayer(this.lastActiveEdge);
    }

    if (effectiveEdge) {
      const layer = this.layers[effectiveEdge];
      if (this.lastActiveEdge !== effectiveEdge) {
        layer.classList.add('is-live');
      }
      // Subtle scale expansion from 0.92 to 1.04 gives the glow organic depth without repaints.
      const scale = 0.92 + effectiveIntensity * 0.12;
      layer.style.opacity = effectiveIntensity.toFixed(3);
      layer.style.transform = this.scaleTransform(effectiveEdge, scale);
    }

    this.lastActiveEdge = effectiveEdge;
    this.lastIntensity = effectiveIntensity;
    this.lastBlocked = blocked;
  }

  /**
   * Brief directional edge pulse for button-triggered or keyboard-triggered flings.
   */
  flash(dir: CommitDir, verticalEdge: 'top' | 'bottom' = 'top'): void {
    this.cancelFlash();
    const targetSide: EdgeSide =
      dir === 'correct' ? 'right' : dir === 'forbidden' ? 'left' : verticalEdge;

    if (this.lastActiveEdge && this.lastActiveEdge !== targetSide) {
      this.resetLayer(this.lastActiveEdge);
    }

    const layer = this.layers[targetSide];
    layer.classList.remove('is-live');
    layer.style.opacity = '0.92';
    layer.style.transform = this.scaleTransform(targetSide, 1.04);

    this.lastActiveEdge = targetSide;
    this.lastIntensity = 0.92;
    this.lastBlocked = false;

    this.flashTimer = window.setTimeout(() => {
      this.flashTimer = null;
      this.clear();
    }, 180);
  }

  /** Smoothly fades out any active edge glow layer. */
  clear(): void {
    this.cancelFlash();
    if (this.lastActiveEdge !== null) {
      this.resetLayer(this.lastActiveEdge);
      this.lastActiveEdge = null;
      this.lastIntensity = 0;
      this.lastBlocked = false;
    }
  }

  /** Removes all created overlay elements and timers. */
  destroy(): void {
    this.cancelFlash();
    this.lastActiveEdge = null;
    this.lastIntensity = 0;
    this.lastBlocked = false;
    for (const side of EDGE_SIDES) {
      this.layers[side].remove();
    }
  }

  private resetLayer(side: EdgeSide): void {
    const layer = this.layers[side];
    layer.classList.remove('is-live');
    layer.style.opacity = '0';
    layer.style.transform = this.scaleTransform(side, 0.92);
  }

  private cancelFlash(): void {
    if (this.flashTimer !== null) {
      window.clearTimeout(this.flashTimer);
      this.flashTimer = null;
    }
  }

  private scaleTransform(side: EdgeSide, scale: number): string {
    if (side === 'right' || side === 'left') {
      return `scaleX(${scale.toFixed(3)})`;
    }
    return `scaleY(${scale.toFixed(3)})`;
  }
}
