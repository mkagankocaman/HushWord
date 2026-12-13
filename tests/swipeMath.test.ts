import { describe, expect, it } from 'vitest';
import {
  EXIT_MAX_DURATION_S,
  EXIT_MIN_DURATION_S,
  MAX_TILT_DEG,
  RUBBER_BAND_LIMIT,
  SWIPE_DIST_THRESHOLD,
  SWIPE_VEL_THRESHOLD,
  computeExitVector,
  computeTilt,
  edgeToCommitDir,
  getActiveEdge,
  glowIntensity,
  resolveSwipe,
  rubberBand,
} from '../src/ui/card/swipeMath';

describe('resolveSwipe', () => {
  const W = 320;
  const H = 440;

  it('commits right drag past distance threshold as correct', () => {
    const dx = W * SWIPE_DIST_THRESHOLD + 2;
    expect(resolveSwipe(dx, 10, 0, 0, W, H, true)).toBe('correct');
  });

  it('commits left drag past distance threshold as forbidden', () => {
    const dx = -(W * SWIPE_DIST_THRESHOLD + 2);
    expect(resolveSwipe(dx, -15, 0, 0, W, H, true)).toBe('forbidden');
  });

  it('commits upward drag past distance threshold as pass when passAllowed is true', () => {
    const dy = -(H * SWIPE_DIST_THRESHOLD + 2);
    expect(resolveSwipe(12, dy, 0, 0, W, H, true)).toBe('pass');
  });

  it('commits downward drag past distance threshold as pass when passAllowed is true', () => {
    const dy = H * SWIPE_DIST_THRESHOLD + 2;
    expect(resolveSwipe(-12, dy, 0, 0, W, H, true)).toBe('pass');
  });

  it('returns null when below both distance and velocity thresholds', () => {
    expect(resolveSwipe(W * 0.2, 5, 0.2, 0, W, H, true)).toBeNull();
    expect(resolveSwipe(-W * 0.2, 5, -0.2, 0, W, H, true)).toBeNull();
    expect(resolveSwipe(5, -H * 0.2, 0, -0.3, W, H, true)).toBeNull();
    expect(resolveSwipe(0, 0, 0, 0, W, H, true)).toBeNull();
  });

  it('commits on fast horizontal flick even below distance threshold', () => {
    expect(resolveSwipe(24, 4, SWIPE_VEL_THRESHOLD + 0.1, 0, W, H, true)).toBe('correct');
    expect(resolveSwipe(-24, -4, -(SWIPE_VEL_THRESHOLD + 0.1), 0, W, H, true)).toBe('forbidden');
  });

  it('commits on fast vertical flick when passAllowed is true', () => {
    expect(resolveSwipe(4, -24, 0, -(SWIPE_VEL_THRESHOLD + 0.1), W, H, true)).toBe('pass');
    expect(resolveSwipe(-4, 24, 0, SWIPE_VEL_THRESHOLD + 0.1, W, H, true)).toBe('pass');
  });

  it('returns null for vertical drag or flick when passAllowed is false', () => {
    expect(resolveSwipe(0, -H * 0.5, 0, -1.2, W, H, false)).toBeNull();
    expect(resolveSwipe(0, H * 0.5, 0, 1.2, W, H, false)).toBeNull();
    expect(resolveSwipe(5, -30, 0, -0.9, W, H, false)).toBeNull();
  });

  it('still allows horizontal commits when passAllowed is false', () => {
    expect(resolveSwipe(W * 0.35, 10, 0.2, 0, W, H, false)).toBe('correct');
    expect(resolveSwipe(-W * 0.35, -10, -0.2, 0, W, H, false)).toBe('forbidden');
  });

  it('cancels when below distance threshold and flicked back toward center', () => {
    expect(resolveSwipe(30, 0, -0.9, 0, W, H, true)).toBeNull();
    expect(resolveSwipe(-30, 0, 0.9, 0, W, H, true)).toBeNull();
    expect(resolveSwipe(0, -30, 0, 0.9, W, H, true)).toBeNull();
  });

  it('handles zero-displacement velocity flicks cleanly', () => {
    expect(resolveSwipe(0, 0, 0.8, 0, W, H, true)).toBe('correct');
    expect(resolveSwipe(0, 0, -0.8, 0, W, H, true)).toBe('forbidden');
    expect(resolveSwipe(0, 0, 0, -0.8, W, H, true)).toBe('pass');
    expect(resolveSwipe(0, 0, 0, -0.8, W, H, false)).toBeNull();
  });

  it('guards against non-positive card dimensions', () => {
    expect(resolveSwipe(100, 0, 0, 0, 0, 0, true)).toBe('correct');
  });
});

describe('rubberBand', () => {
  it('returns 0 at origin and preserves odd symmetry', () => {
    expect(rubberBand(0, 72)).toBe(0);
    expect(rubberBand(-40, 72)).toBeCloseTo(-rubberBand(40, 72), 10);
    expect(rubberBand(40, 72)).toBeGreaterThan(0);
    expect(rubberBand(-40, 72)).toBeLessThan(0);
  });

  it('is strictly monotonically increasing', () => {
    const samples = [-500, -150, -72, -20, 0, 20, 72, 150, 500];
    for (let i = 1; i < samples.length; i++) {
      expect(rubberBand(samples[i], RUBBER_BAND_LIMIT)).toBeGreaterThan(
        rubberBand(samples[i - 1], RUBBER_BAND_LIMIT),
      );
    }
  });

  it('stays strictly below the limit and approaches it asymptotically', () => {
    const limit = 72;
    expect(rubberBand(limit, limit)).toBeCloseTo(limit / 2, 10);
    expect(rubberBand(10_000, limit)).toBeLessThan(limit);
    expect(rubberBand(10_000, limit)).toBeGreaterThan(limit * 0.99);
    expect(rubberBand(-10_000, limit)).toBeGreaterThan(-limit);
    expect(rubberBand(-10_000, limit)).toBeLessThan(-limit * 0.99);
  });

  it('returns 0 when limit is non-positive', () => {
    expect(rubberBand(50, 0)).toBe(0);
    expect(rubberBand(50, -10)).toBe(0);
  });
});

describe('glowIntensity', () => {
  it('returns 0 at zero displacement and 1 at or past the threshold', () => {
    const size = 300;
    const thresholdPx = size * SWIPE_DIST_THRESHOLD;
    expect(glowIntensity(0, size)).toBe(0);
    expect(glowIntensity(thresholdPx / 2, size)).toBeCloseTo(0.5, 5);
    expect(glowIntensity(thresholdPx, size)).toBe(1);
    expect(glowIntensity(thresholdPx * 3, size)).toBe(1);
    expect(glowIntensity(-thresholdPx * 2, size)).toBe(1);
  });

  it('clamps cleanly to [0, 1] and handles invalid sizes', () => {
    expect(glowIntensity(100, 0)).toBe(0);
    expect(glowIntensity(100, -200)).toBe(0);
  });
});

describe('drag helpers', () => {
  it('clamps card tilt within ±MAX_TILT_DEG', () => {
    expect(computeTilt(0)).toBe(0);
    expect(computeTilt(100)).toBeCloseTo(5, 5);
    expect(computeTilt(1000)).toBe(MAX_TILT_DEG);
    expect(computeTilt(-1000)).toBe(-MAX_TILT_DEG);
  });

  it('detects active edge outside deadzone and maps edges to commit directions', () => {
    expect(getActiveEdge(2, -2)).toBeNull();
    expect(getActiveEdge(20, 5)).toBe('right');
    expect(getActiveEdge(-20, 5)).toBe('left');
    expect(getActiveEdge(5, -20)).toBe('top');
    expect(getActiveEdge(5, 20)).toBe('bottom');

    expect(edgeToCommitDir('right')).toBe('correct');
    expect(edgeToCommitDir('left')).toBe('forbidden');
    expect(edgeToCommitDir('top')).toBe('pass');
    expect(edgeToCommitDir('bottom')).toBe('pass');
  });
});

describe('computeExitVector', () => {
  const viewport = { width: 390, height: 844 };
  const card = { width: 320, height: 420 };

  it('clears the viewport completely from centered position on right (correct) and left (forbidden) exits without 2x overshoot', () => {
    const halfDiag = Math.ceil(Math.hypot(card.width, card.height) * 0.5);
    const minNeededX = Math.ceil(viewport.width * 0.5) + halfDiag;
    const right = computeExitVector('correct', { x: 0, y: 0, rot: 0 }, { vx: 0, vy: 0 }, viewport, card);
    const left = computeExitVector('forbidden', { x: 0, y: 0, rot: 0 }, { vx: 0, vy: 0 }, viewport, card);

    expect(right.targetX).toBeGreaterThan(minNeededX);
    expect(right.targetX).toBeLessThan(viewport.width + halfDiag);
    expect(right.targetRot).toBeGreaterThan(0);
    expect(left.targetX).toBeLessThan(-minNeededX);
    expect(Math.abs(left.targetX)).toBeLessThan(viewport.width + halfDiag);
    expect(left.targetRot).toBeLessThan(0);
  });

  it('clears the viewport completely on upward and downward pass exits (defaults to upward)', () => {
    const halfDiag = Math.ceil(Math.hypot(card.width, card.height) * 0.5);
    const minNeededY = Math.ceil(viewport.height * 0.5) + halfDiag;
    const passDefault = computeExitVector('pass', { x: 0, y: 0, rot: 0 }, { vx: 0, vy: 0 }, viewport, card);
    const passUp = computeExitVector('pass', { x: 10, y: -60, rot: 0.5 }, { vx: 0, vy: -0.9 }, viewport, card);
    const passDown = computeExitVector('pass', { x: -10, y: 60, rot: -0.5 }, { vx: 0, vy: 0.9 }, viewport, card);

    expect(passDefault.targetY).toBeLessThan(-minNeededY);
    expect(passUp.targetY).toBeLessThan(-minNeededY);
    expect(passDown.targetY).toBeGreaterThan(minNeededY);
  });

  it('increases exit distance strictly monotonically with flick velocity in every direction', () => {
    const speeds = [0, 0.5, 1.2, 2.5];

    const rightTargets = speeds.map(
      (v) => computeExitVector('correct', { x: 40, y: 0, rot: 2 }, { vx: v, vy: 0 }, viewport, card).targetX,
    );
    const leftTargets = speeds.map(
      (v) => computeExitVector('forbidden', { x: -40, y: 0, rot: -2 }, { vx: -v, vy: 0 }, viewport, card).targetX,
    );
    const upTargets = speeds.map(
      (v) => computeExitVector('pass', { x: 0, y: -40, rot: 0 }, { vx: 0, vy: -v }, viewport, card).targetY,
    );
    const downTargets = speeds.map(
      (v) => computeExitVector('pass', { x: 0, y: 40, rot: 0 }, { vx: 0, vy: v }, viewport, card).targetY,
    );

    for (let i = 1; i < speeds.length; i++) {
      expect(rightTargets[i]).toBeGreaterThan(rightTargets[i - 1]);
      expect(leftTargets[i]).toBeLessThan(leftTargets[i - 1]);
      expect(upTargets[i]).toBeLessThan(upTargets[i - 1]);
      expect(downTargets[i]).toBeGreaterThan(downTargets[i - 1]);
    }
  });

  it('keeps exit duration strictly within [0.50, 0.62] seconds across all velocities', () => {
    for (const v of [0, 0.25, 0.8, 1.5, 4.0, 10.0]) {
      const r = computeExitVector('correct', { x: 0, y: 0, rot: 0 }, { vx: v, vy: 0 }, viewport, card);
      const l = computeExitVector('forbidden', { x: 0, y: 0, rot: 0 }, { vx: -v, vy: 0 }, viewport, card);
      const p = computeExitVector('pass', { x: 0, y: -10, rot: 0 }, { vx: 0, vy: -v }, viewport, card);

      for (const exit of [r, l, p]) {
        expect(exit.duration).toBeGreaterThanOrEqual(EXIT_MIN_DURATION_S);
        expect(exit.duration).toBeLessThanOrEqual(EXIT_MAX_DURATION_S);
      }
    }
  });
});
