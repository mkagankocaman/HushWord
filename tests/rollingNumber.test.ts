import { describe, expect, it, vi } from 'vitest';
import { splitDigits } from '../src/ui/rollingNumber';
import { TimerRing } from '../src/ui/timerRing';

describe('splitDigits', () => {
  it('returns [0] for zero and negative zero', () => {
    expect(splitDigits(0)).toBeDefined();
    expect(splitDigits(0)).toEqual([0]);
    expect(splitDigits(-0)).toEqual([0]);
  });

  it('splits single-digit positive integers', () => {
    for (let d = 1; d <= 9; d++) {
      expect(splitDigits(d)).toEqual([d]);
    }
  });

  it('splits multi-digit integers including 10, 60, and 120', () => {
    expect(splitDigits(10)).toEqual([1, 0]);
    expect(splitDigits(60)).toEqual([6, 0]);
    expect(splitDigits(99)).toEqual([9, 9]);
    expect(splitDigits(100)).toEqual([1, 0, 0]);
    expect(splitDigits(120)).toEqual([1, 2, 0]);
    expect(splitDigits(1024)).toEqual([1, 0, 2, 4]);
  });

  it('clamps negative numbers safely to [0]', () => {
    expect(splitDigits(-1)).toEqual([0]);
    expect(splitDigits(-9)).toEqual([0]);
    expect(splitDigits(-60)).toEqual([0]);
    expect(splitDigits(-0.001)).toEqual([0]);
  });

  it('clamps NaN and non-finite numbers safely to [0]', () => {
    expect(splitDigits(Number.NaN)).toEqual([0]);
    expect(splitDigits(Number.POSITIVE_INFINITY)).toEqual([0]);
    expect(splitDigits(Number.NEGATIVE_INFINITY)).toEqual([0]);
  });

  it('truncates fractional values toward zero for positive inputs', () => {
    expect(splitDigits(0.1)).toEqual([0]);
    expect(splitDigits(0.999)).toEqual([0]);
    expect(splitDigits(9.99)).toEqual([9]);
    expect(splitDigits(10.01)).toEqual([1, 0]);
    expect(splitDigits(59.8)).toEqual([5, 9]);
    expect(splitDigits(120.75)).toEqual([1, 2, 0]);
  });
});

interface MockAnimation {
  playState: AnimationPlayState;
  pause: ReturnType<typeof vi.fn>;
  play: ReturnType<typeof vi.fn>;
  cancel: ReturnType<typeof vi.fn>;
}

function createMockRect(opts?: { length?: number; throwsOnMeasure?: boolean; withAnimate?: boolean }) {
  const animations: MockAnimation[] = [];
  const animateMock = vi.fn(() => {
    const anim: MockAnimation = {
      playState: 'running',
      pause: vi.fn(() => {
        anim.playState = 'paused';
      }),
      play: vi.fn(() => {
        anim.playState = 'running';
      }),
      cancel: vi.fn(() => {
        anim.playState = 'idle';
      }),
    };
    animations.push(anim);
    return anim as unknown as Animation;
  });

  const rect: Record<string, unknown> = {
    style: {
      strokeDasharray: '',
      strokeDashoffset: '',
    },
    getTotalLength: vi.fn(() => {
      if (opts?.throwsOnMeasure) throw new Error('unrendered');
      return opts?.length ?? 225;
    }),
  };

  if (opts?.withAnimate !== false) {
    rect.animate = animateMock;
  }

  return {
    rectEl: rect as unknown as SVGGeometryElement,
    style: rect.style as { strokeDasharray: string; strokeDashoffset: string },
    animateMock,
    animations,
  };
}

describe('TimerRing', () => {
  it('measures perimeter and applies strokeDasharray, falling back to 228 when unavailable', () => {
    const measured = createMockRect({ length: 225 });
    const ring = new TimerRing(measured.rectEl);
    expect(ring.measure()).toBe(225);
    expect(measured.style.strokeDasharray).toBe('225');

    const fallbackZero = createMockRect({ length: 0 });
    const ringZero = new TimerRing(fallbackZero.rectEl);
    expect(ringZero.measure()).toBe(228);
    expect(fallbackZero.style.strokeDasharray).toBe('228');

    const fallbackThrow = createMockRect({ throwsOnMeasure: true });
    const ringThrow = new TimerRing(fallbackThrow.rectEl);
    expect(ringThrow.measure()).toBe(228);
    expect(fallbackThrow.style.strokeDasharray).toBe('228');
  });

  it('starts a single linear WAAPI animation with exact startOffset and cancels previous ones', () => {
    const mock = createMockRect({ length: 200 });
    const ring = new TimerRing(mock.rectEl);
    ring.measure();

    ring.start(30_000, 60_000);
    expect(mock.animateMock).toHaveBeenCalledTimes(1);
    expect(mock.animateMock).toHaveBeenCalledWith(
      [{ strokeDashoffset: 100 }, { strokeDashoffset: 200 }],
      { duration: 30_000, easing: 'linear', fill: 'forwards' },
    );

    ring.start(15_000, 60_000);
    expect(mock.animations[0].cancel).toHaveBeenCalledTimes(1);
    expect(mock.animateMock).toHaveBeenLastCalledWith(
      [{ strokeDashoffset: 150 }, { strokeDashoffset: 200 }],
      { duration: 15_000, easing: 'linear', fill: 'forwards' },
    );
  });

  it('pauses, resumes, resets, sets infinite, and destroys cleanly', () => {
    const mock = createMockRect({ length: 200 });
    const ring = new TimerRing(mock.rectEl);

    ring.start(60_000, 60_000);
    const anim = mock.animations[0];

    ring.pause();
    expect(anim.pause).toHaveBeenCalledTimes(1);

    ring.resume();
    expect(anim.play).toHaveBeenCalledTimes(1);

    ring.setInfinite();
    expect(anim.cancel).toHaveBeenCalledTimes(1);
    expect(mock.style.strokeDashoffset).toBe('0');

    ring.start(20_000, 60_000);
    ring.reset();
    expect(mock.animations[1].cancel).toHaveBeenCalledTimes(1);
    expect(mock.style.strokeDashoffset).toBe('0');

    ring.start(10_000, 60_000);
    ring.destroy();
    expect(mock.animations[2].cancel).toHaveBeenCalledTimes(1);
  });

  it('falls back to setting strokeDashoffset directly when Element.prototype.animate is absent', () => {
    const mock = createMockRect({ length: 200, withAnimate: false });
    const ring = new TimerRing(mock.rectEl);
    ring.measure();

    ring.start(30_000, 60_000);
    expect(mock.style.strokeDashoffset).toBe('100');

    ring.start(0, 60_000);
    expect(mock.style.strokeDashoffset).toBe('200');
  });
});
