import { describe, expect, it } from 'vitest';
import {
  ADVANCE_CROSSFADE_MS,
  ADVANCE_LOCK_MS,
  ADVANCE_REVEAL_DELAY_MS,
  EXIT_CLEARANCE_MARGIN_PX,
  EXIT_MAX_DURATION_S,
  EXIT_MIN_DURATION_S,
  EXIT_VELOCITY_DISTANCE_MS,
  REDUCED_MOTION_EXIT_MS,
  computeExitVector,
} from '../src/ui/card/swipeMath';

describe('card exit & advance timing contracts', () => {
  const viewports = [
    { name: 'small-mobile-320', width: 320, height: 568 },
    { name: 'mobile-390', width: 390, height: 844 },
    { name: 'tablet-768', width: 768, height: 1024 },
    { name: 'desktop-1440', width: 1440, height: 900 },
  ];
  const card = { width: 340, height: 448 };

  it('guarantees exact center-to-edge off-screen clearance across mobile, tablet, and desktop viewports', () => {
    const halfDiag = Math.ceil(Math.hypot(card.width, card.height) * 0.5);

    for (const vp of viewports) {
      const right = computeExitVector('correct', { x: 0, y: 0, rot: 0 }, { vx: 0, vy: 0 }, vp, card);
      const left = computeExitVector('forbidden', { x: 0, y: 0, rot: 0 }, { vx: 0, vy: 0 }, vp, card);
      const up = computeExitVector('pass', { x: 0, y: -1, rot: 0 }, { vx: 0, vy: 0 }, vp, card);
      const down = computeExitVector('pass', { x: 0, y: 1, rot: 0 }, { vx: 0, vy: 0 }, vp, card);

      const expectedX = Math.ceil(vp.width * 0.5) + halfDiag + EXIT_CLEARANCE_MARGIN_PX;
      const expectedY = Math.ceil(vp.height * 0.5) + halfDiag + EXIT_CLEARANCE_MARGIN_PX;

      expect(right.targetX).toBe(expectedX);
      expect(Math.abs(left.targetX)).toBe(expectedX);
      expect(Math.abs(up.targetY)).toBe(expectedY);
      expect(down.targetY).toBe(expectedY);

      // Verify a centered card's trailing rotated edge clears the viewport edge by EXIT_CLEARANCE_MARGIN_PX
      const finalCenterRight = vp.width * 0.5 + right.targetX;
      expect(finalCenterRight - halfDiag).toBeGreaterThanOrEqual(vp.width + EXIT_CLEARANCE_MARGIN_PX);

      const finalCenterDown = vp.height * 0.5 + down.targetY;
      expect(finalCenterDown - halfDiag).toBeGreaterThanOrEqual(vp.height + EXIT_CLEARANCE_MARGIN_PX);
    }
  });

  it('selects vertical pass direction from velocity when initial dy is zero', () => {
    const vp = { width: 390, height: 844 };
    const halfDiag = Math.ceil(Math.hypot(card.width, card.height) * 0.5);
    const minY = Math.ceil(vp.height * 0.5) + halfDiag;
    const flickDown = computeExitVector('pass', { x: 0, y: 0, rot: 0 }, { vx: 0, vy: 1.1 }, vp, card);
    const flickUp = computeExitVector('pass', { x: 0, y: 0, rot: 0 }, { vx: 0, vy: -1.1 }, vp, card);

    expect(flickDown.targetY).toBeGreaterThan(minY);
    expect(flickUp.targetY).toBeLessThan(-minY);
  });

  it('shortens exit duration smoothly for faster flicks without leaving [0.50, 0.62]s', () => {
    const vp = { width: 390, height: 844 };
    const slow = computeExitVector('correct', { x: 0, y: 0, rot: 0 }, { vx: 0, vy: 0 }, vp, card);
    const medium = computeExitVector('correct', { x: 0, y: 0, rot: 0 }, { vx: 1.0, vy: 0 }, vp, card);
    const fast = computeExitVector('correct', { x: 0, y: 0, rot: 0 }, { vx: 3.0, vy: 0 }, vp, card);

    expect(slow.duration).toBeCloseTo(EXIT_MAX_DURATION_S, 5);
    expect(medium.duration).toBeLessThan(slow.duration);
    expect(medium.duration).toBeGreaterThan(EXIT_MIN_DURATION_S);
    expect(fast.duration).toBeCloseTo(EXIT_MIN_DURATION_S, 5);
  });

  it('guards against zero or negative viewport and card sizes', () => {
    const exit = computeExitVector(
      'correct',
      { x: 0, y: 0, rot: 0 },
      { vx: 0.5, vy: 0 },
      { width: 0, height: 0 },
      { width: 0, height: 0 },
    );
    expect(Number.isFinite(exit.targetX)).toBe(true);
    expect(Number.isFinite(exit.targetY)).toBe(true);
    expect(exit.targetX).toBeGreaterThan(400);
    expect(exit.duration).toBeGreaterThanOrEqual(EXIT_MIN_DURATION_S);
    expect(exit.duration).toBeLessThanOrEqual(EXIT_MAX_DURATION_S);
  });

  it('matches calibrated v2.2 glide, deck-advance, and reduced-motion timing constants', () => {
    expect(EXIT_MIN_DURATION_S).toBe(0.50);
    expect(EXIT_MAX_DURATION_S).toBe(0.62);
    expect(EXIT_CLEARANCE_MARGIN_PX).toBe(48);
    expect(EXIT_VELOCITY_DISTANCE_MS).toBe(110);
    expect(REDUCED_MOTION_EXIT_MS).toBeLessThanOrEqual(160);
    expect(ADVANCE_REVEAL_DELAY_MS).toBe(220);
    expect(ADVANCE_CROSSFADE_MS).toBe(200);
    expect(ADVANCE_LOCK_MS).toBe(240);
    expect(ADVANCE_LOCK_MS).toBeGreaterThan(ADVANCE_REVEAL_DELAY_MS);
  });
});
