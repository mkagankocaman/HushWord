import type { SwipeDir } from '../../types';

export type { SwipeDir };
export type CommitDir = Exclude<SwipeDir, null>;
export type EdgeSide = 'right' | 'left' | 'top' | 'bottom';

export interface CardExitFrom {
  x: number;
  y: number;
  rot: number;
}

export interface CardExitVelocity {
  vx: number;
  vy: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface CardSize {
  width: number;
  height: number;
}

export interface ExitVector {
  targetX: number;
  targetY: number;
  targetRot: number;
  duration: number;
}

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

/** Fly-off exit duration bounds (seconds) for full-motion card exits. */
export const EXIT_MIN_DURATION_S = 0.50;
export const EXIT_MAX_DURATION_S = 0.62;

/** Timing constants (ms) for deck-advance reveal and interaction lock. */
export const ADVANCE_REVEAL_DELAY_MS = 220;
export const ADVANCE_CROSSFADE_MS = 200;
export const ADVANCE_LOCK_MS = 240;
export const REDUCED_MOTION_EXIT_MS = 150;

/** Extra off-screen clearance margin (px) beyond viewport edge + rotated card radius. */
export const EXIT_CLEARANCE_MARGIN_PX = 48;

/** Velocity multiplier (ms) converting px/ms flick speed into extra fly-off distance. */
export const EXIT_VELOCITY_DISTANCE_MS = 110;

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
 * Computes the off-screen fly-out target vector and exit duration for a committed card.
 * Guarantees full viewport clearance from the centered deck (including rotated bounding diagonal)
 * along the exit axis, monotonically increases distance with velocity, and clamps duration to [0.50, 0.62]s.
 */
export function computeExitVector(
  dir: CommitDir,
  from: CardExitFrom,
  vel: CardExitVelocity,
  viewport: ViewportSize,
  cardSize: CardSize,
): ExitVector {
  const safeVw = viewport.width > 0 ? viewport.width : 420;
  const safeVh = viewport.height > 0 ? viewport.height : 760;
  const safeCw = cardSize.width > 0 ? cardSize.width : 320;
  const safeCh = cardSize.height > 0 ? cardSize.height : 440;

  // Half the card diagonal accounts for the worst-case rotated bounding box overhang.
  const halfDiag = Math.ceil(Math.hypot(safeCw, safeCh) * 0.5);

  const axisVel = dir === 'pass' ? Math.abs(vel.vy) : Math.abs(vel.vx);
  const speedBoost = axisVel * EXIT_VELOCITY_DISTANCE_MS;
  const duration = Math.max(
    EXIT_MIN_DURATION_S,
    Math.min(EXIT_MAX_DURATION_S, EXIT_MAX_DURATION_S - axisVel * 0.05),
  );

  if (dir === 'correct' || dir === 'forbidden') {
    const signX = dir === 'correct' ? 1 : -1;
    // True center-to-edge distance plus rotated half-diagonal and breathing margin.
    const minClearanceX = Math.ceil(safeVw * 0.5) + halfDiag + EXIT_CLEARANCE_MARGIN_PX;
    const forwardStart = Math.sign(from.x) === signX ? Math.abs(from.x) : 0;
    const targetMagX = Math.max(minClearanceX, forwardStart + safeCw) + speedBoost;
    const targetX = signX * targetMagX;
    const targetY = from.y + Math.max(-220, Math.min(220, vel.vy * 180)) - 14;
    const targetRot =
      signX > 0
        ? Math.min(28, Math.max(14, from.rot + 14))
        : Math.max(-28, Math.min(-14, from.rot - 14));

    return { targetX, targetY, targetRot, duration };
  }

  // Pass flies upward by default unless dragged or flicked downward.
  const signY = from.y !== 0 ? Math.sign(from.y) : vel.vy !== 0 ? Math.sign(vel.vy) : -1;
  const minClearanceY = Math.ceil(safeVh * 0.5) + halfDiag + EXIT_CLEARANCE_MARGIN_PX;
  const forwardStartY = Math.sign(from.y) === signY ? Math.abs(from.y) : 0;
  const targetMagY = Math.max(minClearanceY, forwardStartY + safeCh) + speedBoost;
  const targetY = signY * targetMagY;
  const targetX = from.x + Math.max(-180, Math.min(180, vel.vx * 160));
  const rotSign = from.x !== 0 ? Math.sign(from.x) : vel.vx !== 0 ? Math.sign(vel.vx) : -1;
  const targetRot = from.rot + rotSign * 6;

  return { targetX, targetY, targetRot, duration };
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
