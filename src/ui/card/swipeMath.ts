import type { SwipeDir } from '../../types';

export type { SwipeDir };
export type CommitDir = Exclude<SwipeDir, null>;
export type EdgeSide = 'right' | 'left' | 'top' | 'bottom';

/** Commit threshold as a fraction of the card's width/height along the drag axis. */
export const SWIPE_DIST_THRESHOLD = 0.28;

/** Commit velocity threshold in pixels per millisecond (flick). */
export const SWIPE_VEL_THRESHOLD = 0.55;

/** Maximum card rotation during drag (degrees). */
export const MAX_TILT_DEG = 14;

/** Degrees of card tilt per pixel of horizontal displacement. */
export const TILT_FACTOR = 0.05;

/** Asymptotic travel limit (px) for vertical drag when passes are exhausted. */
export const RUBBER_BAND_LIMIT = 72;

/** Small movement deadzone (px) before activating directional edge glow. */
export const DRAG_DEADZONE_PX = 4;

/**
 * Resolves a completed drag gesture into a swipe action or null (spring back).
 * Commits when either distance ratio >= 0.28 or axis velocity >= 0.55 px/ms.
 */
export function resolveSwipe(
  dx: number,
  dy: number,
  vx: number,
  vy: number,
  w: number,
  h: number,
  passAllowed: boolean,
): SwipeDir {
  const safeW = w > 0 ? w : 1;
  const safeH = h > 0 ? h : 1;
  const hasDisplacement = dx !== 0 || dy !== 0;
  const horizontal = hasDisplacement
    ? Math.abs(dx) >= Math.abs(dy)
    : Math.abs(vx) >= Math.abs(vy);

  const axisDist = horizontal ? dx : dy;
  const axisVel = horizontal ? vx : vy; // px/ms
  const distRatio = Math.abs(axisDist) / (horizontal ? safeW : safeH);
  const absVel = Math.abs(axisVel);

  const passedDist = distRatio >= SWIPE_DIST_THRESHOLD;
  const passedVel = absVel >= SWIPE_VEL_THRESHOLD;

  if (!passedDist && !passedVel) {
    return null;
  }

  // If triggered purely by velocity while pulling back toward center, cancel instead of committing.
  if (!passedDist && axisDist !== 0 && axisVel !== 0 && Math.sign(axisDist) !== Math.sign(axisVel)) {
    return null;
  }

  if (horizontal) {
    const sign = dx !== 0 ? dx : vx;
    return sign > 0 ? 'correct' : 'forbidden';
  }

  return passAllowed ? 'pass' : null;
}

/**
 * Diminishing rubber-band displacement for blocked vertical drags (0 passes left).
 * Odd, strictly monotonic, and asymptotically bounded by (-limit, +limit).
 */
export function rubberBand(d: number, limit: number = RUBBER_BAND_LIMIT): number {
  if (d === 0 || limit <= 0) return 0;
  return (limit * d) / (limit + Math.abs(d));
}

/**
 * Normalised edge-glow intensity in [0, 1], reaching 1 at the commit distance threshold.
 */
export function glowIntensity(d: number, size: number): number {
  if (size <= 0) return 0;
  const raw = Math.abs(d) / (size * SWIPE_DIST_THRESHOLD);
  return Math.max(0, Math.min(1, raw));
}

/**
 * Computes clamped card tilt angle (degrees) proportional to horizontal offset.
 */
export function computeTilt(dx: number): number {
  const angle = dx * TILT_FACTOR;
  return Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, angle));
}

/**
 * Determines which viewport edge corresponds to the dominant drag axis,
 * returning null while inside the initial deadzone.
 */
export function getActiveEdge(dx: number, dy: number): EdgeSide | null {
  if (Math.abs(dx) < DRAG_DEADZONE_PX && Math.abs(dy) < DRAG_DEADZONE_PX) {
    return null;
  }
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? 'right' : 'left';
  }
  return dy < 0 ? 'top' : 'bottom';
}

/** Maps a viewport edge side to its semantic swipe commit direction. */
export function edgeToCommitDir(edge: EdgeSide): CommitDir {
  if (edge === 'right') return 'correct';
  if (edge === 'left') return 'forbidden';
  return 'pass';
}
