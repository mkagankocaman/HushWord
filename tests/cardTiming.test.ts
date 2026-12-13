import { describe, expect, it } from 'vitest';
import {
  ADVANCE_CROSSFADE_MS,
  ADVANCE_LOCK_MS,
  ADVANCE_REVEAL_DELAY_MS,
  EXIT_CLEARANCE_MARGIN_PX,
  EXIT_MAX_DURATION_S,
  EXIT_MIN_DURATION_S,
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

  it('guarantees full off-screen clearance across mobile, tablet, and desktop viewports', () => {
    const halfDiag = Math.ceil(Math.hypot(card.width, card.height) * 0.5);

    for (const vp of viewports) {
      const right = computeExitVector('correct', { x: 0, y: 0, rot: 0 }, { vx: 0, vy: 0 }, vp, card);
      const left = computeExitVector('forbidden', { x: 0, y: 0, rot: 0 }, { vx: 0, vy: 0 }, vp, card);
      const up = computeExitVector('pass', { x: 0, y: -1, rot: 0 }, { vx: 0, vy: 0 }, vp, card);
      const down = computeExitVector('pass', { x: 0, y: 1, rot: 0 }, { vx: 0, vy: 0 }, vp, card);

      const minX = Math.max(vp.width, card.width) + halfDiag + EXIT_CLEARANCE_MARGIN_PX;
      const minY = Math.max(vp.height, card.height) + halfDiag + EXIT_CLEARANCE_MARGIN_PX;

      expect(right.targetX).toBeGreaterThanOrEqual(minX);
      expect(Math.abs(left.targetX)).toBeGreaterThanOrEqual(minX);
      expect(Math.abs(up.targetY)).toBeGreaterThanOrEqual(minY);
      expect(down.targetY).toBeGreaterThanOrEqual(minY);
    }
  });

  it('selects vertical pass direction from velocity when initial dy is zero', () => {
    const vp = { width: 390, height: 844 };
    const flickDown = computeExitVector('pass', { x: 0, y: 0, rot: 0 }, { vx: 0, vy: 1.1 }, vp, card);
    const flickUp = computeExitVector('pass', { x: 0, y: 0, rot: 0 }, { vx: 0, vy: -1.1 }, vp, card);

    expect(flickDown.targetY).toBeGreaterThan(vp.height);
    expect(flickUp.targetY).toBeLessThan(-vp.height);
  });

  it('shortens exit duration smoothly for faster flicks without leaving [0.38, 0.45]s', () => {
    const vp = { width: 390, height: 844 };
    const slow = computeExitVector('correct', { x: 0, y: 0, rot: 0 }, { vx: 0, vy: 0 }, vp, card);
    const medium = computeExitVector('correct', { x: 0, y: 0, rot: 0 }, { vx: 0.8, vy: 0 }, vp, card);
    const fast = computeExitVector('correct', { x: 0, y: 0, rot: 0 }, { vx: 2.5, vy: 0 }, vp, card);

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

  it('maintains coherent deck-advance and reduced-motion timing invariants', () => {
    expect(EXIT_MIN_DURATION_S).toBe(0.38);
    expect(EXIT_MAX_DURATION_S).toBe(0.45);
    expect(REDUCED_MOTION_EXIT_MS).toBeLessThanOrEqual(160);
    expect(ADVANCE_REVEAL_DELAY_MS).toBeGreaterThanOrEqual(140);
    expect(ADVANCE_REVEAL_DELAY_MS).toBeLessThanOrEqual(200);
    expect(ADVANCE_CROSSFADE_MS).toBeGreaterThanOrEqual(100);
    expect(ADVANCE_CROSSFADE_MS).toBeLessThanOrEqual(180);
    // Unlock happens shortly after reveal starts so unseen cards stay locked while advancing.
    expect(ADVANCE_LOCK_MS).toBeGreaterThan(ADVANCE_REVEAL_DELAY_MS);
    expect(ADVANCE_LOCK_MS).toBeLessThanOrEqual(260);
  });
});
