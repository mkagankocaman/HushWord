import { describe, expect, it } from 'vitest';
import {
  FIT_TEXT_STEP_PX,
  MIN_CARD_WORD_PX,
  computeFitFontSize,
} from '../src/ui/card/fitText';

describe('computeFitFontSize', () => {
  it('returns max immediately when the text already fits at max size', () => {
    let calls = 0;
    const size = computeFitFontSize(
      (px) => {
        calls++;
        return px <= 36;
      },
      15,
      34,
    );
    expect(size).toBe(34);
    expect(calls).toBe(1);
  });

  it('shrinks via binary search to within step precision of the exact threshold', () => {
    const threshold = 23.7;
    const size = computeFitFontSize((px) => px <= threshold, 15, 34, 0.5);

    expect(size).toBeLessThanOrEqual(threshold);
    expect(threshold - size).toBeLessThanOrEqual(0.5);
    expect(size).toBeGreaterThanOrEqual(15);
  });

  it('supports custom step sizes cleanly', () => {
    const threshold = 19.3;
    const fine = computeFitFontSize((px) => px <= threshold, 15, 34, 0.1);
    const coarse = computeFitFontSize((px) => px <= threshold, 15, 34, 1);

    expect(fine).toBeLessThanOrEqual(threshold);
    expect(threshold - fine).toBeLessThanOrEqual(0.1);
    expect(coarse).toBeLessThanOrEqual(threshold);
    expect(threshold - coarse).toBeLessThanOrEqual(1);
  });

  it('clamps cleanly at min when even min does not fit', () => {
    const size = computeFitFontSize(() => false, 15, 34);
    expect(size).toBe(15);
  });

  it('is monotonically non-decreasing as available threshold grows', () => {
    const thresholds = [10, 15, 17.2, 20.5, 24.8, 29.1, 34, 50];
    const results = thresholds.map((limit) =>
      computeFitFontSize((px) => px <= limit, 15, 34, FIT_TEXT_STEP_PX),
    );

    for (let i = 1; i < results.length; i++) {
      expect(results[i]).toBeGreaterThanOrEqual(results[i - 1]);
    }
    expect(results[0]).toBe(15);
    expect(results[results.length - 1]).toBe(34);
  });

  it('handles degenerate and invalid bounds safely without hanging', () => {
    expect(computeFitFontSize(() => true, 24, 24)).toBe(24);
    expect(computeFitFontSize(() => true, 28, 20)).toBe(28);
    expect(computeFitFontSize((px) => px <= 22, 15, 34, 0)).toBeLessThanOrEqual(22);
    expect(computeFitFontSize((px) => px <= 22, 15, 34, -1)).toBeLessThanOrEqual(22);
    expect(computeFitFontSize((px) => px <= 22, 15, 34, Number.NaN)).toBeLessThanOrEqual(22);
    expect(computeFitFontSize(() => true, Number.NaN, 34)).toBe(MIN_CARD_WORD_PX);
  });
});
