import type { CommitDir, EdgeSide } from './swipeMath';

const EDGE_SIDES: readonly EdgeSide[] = ['right', 'left', 'top', 'bottom'];

/**
 * Manages the 4 viewport-fixed directional edge glow overlays.
 * Updates only GPU-composited properties (opacity and scale) for 60fps feedback.
 */
export class EdgeGlow {
  private readonly root: HTMLElement;
  private readonly layers: Record<EdgeSide, HTMLDivElement>;
  private flashTimer: number | null = null;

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
   * When blocked (e.g. vertical drag with 0 passes left), keeps amber glow suppressed.
   */
  update(activeEdge: EdgeSide | null, intensity: number, blocked = false): void {
    this.cancelFlash();
    const clamped = blocked ? 0 : Math.max(0, Math.min(1, intensity));

    for (const side of EDGE_SIDES) {
      const layer = this.layers[side];
      if (side === activeEdge && clamped > 0.01) {
        layer.classList.add('is-live');
        // Subtle scale expansion from 0.92 to 1.04 gives the glow organic depth without repaints.
        const scale = 0.92 + clamped * 0.12;
        layer.style.opacity = clamped.toFixed(3);
        layer.style.transform = this.scaleTransform(side, scale);
      } else {
        layer.classList.remove('is-live');
        layer.style.opacity = '0';
        layer.style.transform = this.scaleTransform(side, 0.92);
      }
    }
  }

  /**
   * Brief directional edge pulse for button-triggered or keyboard-triggered flings.
   */
  flash(dir: CommitDir, verticalEdge: 'top' | 'bottom' = 'top'): void {
    this.cancelFlash();
    const targetSide: EdgeSide =
      dir === 'correct' ? 'right' : dir === 'forbidden' ? 'left' : verticalEdge;

    for (const side of EDGE_SIDES) {
      const layer = this.layers[side];
      layer.classList.remove('is-live');
      if (side === targetSide) {
        layer.style.opacity = '0.92';
        layer.style.transform = this.scaleTransform(side, 1.04);
      } else {
        layer.style.opacity = '0';
        layer.style.transform = this.scaleTransform(side, 0.92);
      }
    }

    this.flashTimer = window.setTimeout(() => {
      this.flashTimer = null;
      this.clear();
    }, 180);
  }

  /** Smoothly fades out all 4 edge glow layers. */
  clear(): void {
    this.cancelFlash();
    for (const side of EDGE_SIDES) {
      const layer = this.layers[side];
      layer.classList.remove('is-live');
      layer.style.opacity = '0';
      layer.style.transform = this.scaleTransform(side, 0.92);
    }
  }

  /** Removes all created overlay elements and timers. */
  destroy(): void {
    this.cancelFlash();
    for (const side of EDGE_SIDES) {
      this.layers[side].remove();
    }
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
