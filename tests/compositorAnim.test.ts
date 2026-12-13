import { describe, expect, it } from 'vitest';
import {
  buildSpringKeyframes,
  estimateSpringDurationMs,
  formatTransform,
  runWaapi,
} from '../src/ui/card/compositorAnim';

const TRANSFORM_PATTERN =
  /^translate3d\(-?\d+\.\d{2}px, -?\d+\.\d{2}px, 0\) rotate\(-?\d+\.\d{2}deg\) scale\(\d+\.\d{4}\)$/;

function parseTranslateX(transform: string): number {
  const match = transform.match(/^translate3d\((-?\d+\.\d+)px,/);
  if (!match) throw new Error(`Invalid transform string: ${transform}`);
  return Number(match[1]);
}

describe('buildSpringKeyframes', () => {
  it('starts at exact `from` and ends at exact `to` with default 16 samples', () => {
    const from = { x: 120, y: -35, rot: 8.5, scale: 0.96 };
    const to = { x: 0, y: 0, rot: 0, scale: 1 };
    const frames = buildSpringKeyframes(from, to, { stiffness: 340, damping: 28 });

    expect(frames).toHaveLength(16);
    expect(frames[0].transform).toBe(formatTransform(from));
    expect(frames[frames.length - 1].transform).toBe(formatTransform(to));
  });

  it('produces valid GPU-compositable transform strings on every keyframe', () => {
    const frames = buildSpringKeyframes(
      { x: -9, y: 11, rot: -2.8, scale: 0.975 },
      { x: 0, y: 0, rot: 0, scale: 1 },
      { stiffness: 240, damping: 26, samples: 20 },
    );

    expect(frames).toHaveLength(20);
    for (const frame of frames) {
      expect(typeof frame.transform).toBe('string');
      expect(frame.transform as string).toMatch(TRANSFORM_PATTERN);
      expect(frame.transform as string).not.toContain('NaN');
      expect(frame.transform as string).not.toContain('Infinity');
    }
  });

  it('respects custom sample counts and clamps below 2 safely', () => {
    const from = { x: 80, y: 0, rot: 4 };
    const to = { x: 0, y: 0, rot: 0 };

    expect(buildSpringKeyframes(from, to, { stiffness: 240, damping: 26, samples: 8 })).toHaveLength(8);
    expect(buildSpringKeyframes(from, to, { stiffness: 240, damping: 26, samples: 1 })).toHaveLength(2);
    expect(buildSpringKeyframes(from, to, { stiffness: 240, damping: 26, samples: 0 })).toHaveLength(2);
  });

  it('models damped spring oscillation and settling cleanly across damping regimes', () => {
    const from = { x: 200, y: 0, rot: 0 };
    const to = { x: 0, y: 0, rot: 0 };

    // Lightly damped (underdamped): crosses target slightly then settles back toward 0
    const underdamped = buildSpringKeyframes(from, to, {
      stiffness: 360,
      damping: 14,
      durationMs: 650,
      samples: 24,
    });
    const underXs = underdamped.map((f) => parseTranslateX(f.transform as string));
    expect(Math.min(...underXs)).toBeLessThan(0);
    expect(Math.abs(underXs[underXs.length - 2])).toBeLessThan(15);
    expect(underXs[underXs.length - 1]).toBe(0);

    // Critically damped: zeta = 1 -> damping = 2 * sqrt(225 * 1) = 30
    const critical = buildSpringKeyframes(from, to, {
      stiffness: 225,
      damping: 30,
      samples: 16,
    });
    const critXs = critical.map((f) => parseTranslateX(f.transform as string));
    for (let i = 1; i < critXs.length; i++) {
      expect(critXs[i]).toBeLessThanOrEqual(critXs[i - 1] + 0.01);
    }

    // Overdamped: zeta > 1 -> monotonic decay without overshoot
    const overdamped = buildSpringKeyframes(from, to, {
      stiffness: 200,
      damping: 50,
      samples: 16,
    });
    const overXs = overdamped.map((f) => parseTranslateX(f.transform as string));
    for (let i = 1; i < overXs.length; i++) {
      expect(overXs[i]).toBeLessThanOrEqual(overXs[i - 1] + 0.01);
    }
  });

  it('interpolates optional opacity clamped within [0, 1]', () => {
    const frames = buildSpringKeyframes(
      { x: -300, y: -10, rot: -12, scale: 1, opacity: 0.45 },
      { x: 0, y: 0, rot: 0, scale: 1, opacity: 1 },
      { stiffness: 260, damping: 26, samples: 12 },
    );

    expect(frames[0].opacity).toBe(0.45);
    expect(frames[frames.length - 1].opacity).toBe(1);
    for (const frame of frames) {
      expect(typeof frame.opacity).toBe('number');
      expect(frame.opacity as number).toBeGreaterThanOrEqual(0);
      expect(frame.opacity as number).toBeLessThanOrEqual(1);
    }
  });

  it('estimates bounded settling durations and supports explicit overrides', () => {
    expect(estimateSpringDurationMs({ stiffness: 340, damping: 28 })).toBeGreaterThanOrEqual(280);
    expect(estimateSpringDurationMs({ stiffness: 340, damping: 28 })).toBeLessThanOrEqual(750);
    expect(estimateSpringDurationMs({ stiffness: 240, damping: 26, durationMs: 410 })).toBe(410);
  });
});

describe('runWaapi fallback', () => {
  it('safely resolves and applies final forwards styles when el.animate is unavailable', async () => {
    const fakeEl = {
      style: { transform: '', opacity: '' },
    } as unknown as HTMLElement;

    const handle = runWaapi(
      fakeEl,
      [
        { transform: formatTransform({ x: 0, y: 0, rot: 0, scale: 1 }), opacity: 1 },
        { transform: formatTransform({ x: 500, y: 0, rot: 14, scale: 1 }), opacity: 0 },
      ],
      { duration: 500, fill: 'forwards' },
    );

    await expect(handle.finished).resolves.toBeUndefined();
    expect(fakeEl.style.transform).toBe(formatTransform({ x: 500, y: 0, rot: 14, scale: 1 }));
    expect(fakeEl.style.opacity).toBe('0');
    expect(() => handle.stop()).not.toThrow();
  });
});
