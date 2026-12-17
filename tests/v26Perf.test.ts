import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SoundManager } from '../src/audio/SoundManager';
import {
  pauseTurnTimer,
  startTurnTimer,
  stopTurnTimer,
} from '../src/game/timer';
import { gameState } from '../src/state/gameState';
import {
  type CompositorAnimHandle,
  runFade,
  runSpring,
} from '../src/ui/card/compositorAnim';
import {
  FIT_TEXT_STEP_PX,
  MIN_CARD_WORD_PX,
  clearFitTextCache,
  computeFitFontSize,
  fitCardWord,
} from '../src/ui/card/fitText';

function getNodeModule<T>(id: string): T {
  const proc = (
    globalThis as unknown as {
      process: { getBuiltinModule: (modId: string) => T };
    }
  ).process;
  return proc.getBuiltinModule(id);
}

const fs = getNodeModule<{
  readFileSync: (fileUrl: URL | string, encoding: 'utf8') => string;
  readdirSync: (dirPath: string, opts: { withFileTypes: true }) => Array<{
    name: string;
    isDirectory: () => boolean;
  }>;
}>('node:fs');

const path = getNodeModule<{
  join: (...parts: string[]) => string;
  resolve: (...parts: string[]) => string;
}>('node:path');

function readRepoFile(relFromTests: string): string {
  return fs.readFileSync(new URL(relFromTests, import.meta.url), 'utf8');
}

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (entry.name.endsWith('.ts')) {
      results.push(full);
    }
  }
  return results;
}

describe('timer.ts drift-corrected boundary scheduling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    gameState.turnDuration = 60;
    gameState.remainingMs = 60_000;
    gameState.timeLeft = 60;
    gameState.turnEndTime = 0;
    gameState.lastTickedSecond = null;
    gameState.isPaused = false;
  });

  afterEach(() => {
    stopTurnTimer();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('wakes once per second (~60 wakeups for a 60s turn, not 600) and emits exact ticks', () => {
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');
    const ticks: number[] = [];
    let timeUpCount = 0;

    startTurnTimer({
      onTick: (sec) => ticks.push(sec),
      onTimeUp: () => {
        timeUpCount++;
      },
    });

    vi.advanceTimersByTime(60_000);

    expect(timeUpCount).toBe(1);
    expect(ticks[0]).toBe(60);
    expect(ticks[ticks.length - 1]).toBe(0);
    expect(ticks).toHaveLength(61);
    expect(setTimeoutSpy.mock.calls.length).toBeGreaterThanOrEqual(59);
    expect(setTimeoutSpy.mock.calls.length).toBeLessThanOrEqual(65);
  });

  it('preserves exact remainingMs across pause and aligns resume wakeup to the next boundary', () => {
    const ticks: number[] = [];
    let timeUpCount = 0;

    startTurnTimer({
      onTick: (sec) => ticks.push(sec),
      onTimeUp: () => {
        timeUpCount++;
      },
    });

    vi.advanceTimersByTime(12_340);
    gameState.isPaused = true;
    const pausedMs = pauseTurnTimer();

    expect(pausedMs).toBe(47_660);
    expect(gameState.remainingMs).toBe(47_660);
    expect(gameState.timeLeft).toBe(48);

    const ticksAtPause = ticks.length;
    vi.advanceTimersByTime(5_000);
    expect(ticks).toHaveLength(ticksAtPause);

    gameState.isPaused = false;
    startTurnTimer({
      onTick: (sec) => ticks.push(sec),
      onTimeUp: () => {
        timeUpCount++;
      },
    });

    // Next whole-second boundary (48 -> 47) is 660ms away (+4ms guard = 664ms)
    vi.advanceTimersByTime(663);
    expect(gameState.timeLeft).toBe(48);
    vi.advanceTimersByTime(1);
    expect(gameState.timeLeft).toBe(47);

    vi.advanceTimersByTime(47_000);
    expect(timeUpCount).toBe(1);
  });
});

describe('fitText.ts initialGuess & bounded cache', () => {
  afterEach(() => {
    clearFitTextCache();
    vi.restoreAllMocks();
  });

  it('reduces predicate calls with initialGuess while preserving step precision', () => {
    const cases = [
      { threshold: 18.2, guess: 17.5 },
      { threshold: 18.2, guess: 18.8 },
      { threshold: 26.4, guess: 25.3 },
    ];

    for (const { threshold, guess } of cases) {
      let baselineCalls = 0;
      const baseline = computeFitFontSize(
        (px) => {
          baselineCalls++;
          return px <= threshold;
        },
        MIN_CARD_WORD_PX,
        34,
        FIT_TEXT_STEP_PX,
      );

      let guessCalls = 0;
      const withGuess = computeFitFontSize(
        (px) => {
          guessCalls++;
          return px <= threshold;
        },
        MIN_CARD_WORD_PX,
        34,
        FIT_TEXT_STEP_PX,
        guess,
      );

      expect(withGuess).toBeLessThanOrEqual(threshold);
      expect(threshold - withGuess).toBeLessThanOrEqual(FIT_TEXT_STEP_PX);
      expect(baseline).toBeLessThanOrEqual(threshold);
      expect(guessCalls).toBeLessThan(baselineCalls);
    }
  });

  it('caches fitted results per word/width/maxPx and clears cleanly via clearFitTextCache', () => {
    let tokenWidthsMeasured = 0;
    const token = {
      className: 'card-word-token',
      textContent: 'CUMHURBAŞKANLIĞI',
      get offsetWidth(): number {
        tokenWidthsMeasured++;
        const px = parseFloat(wordEl.style.fontSize || '34');
        // Fits at <= 18px when maxTokenWidth = 199
        return Math.round(px * 11);
      },
    };

    const wordEl = {
      dataset: { word: 'CUMHURBAŞKANLIĞI' } as Record<string, string>,
      textContent: 'CUMHURBAŞKANLIĞI',
      style: { fontSize: '' },
      querySelectorAll: () => [token],
      get scrollHeight(): number {
        const px = parseFloat(wordEl.style.fontSize || '34');
        return Math.ceil(px * 1.2);
      },
      get scrollWidth(): number {
        return token.offsetWidth;
      },
    } as unknown as HTMLElement;

    const regionEl = {
      clientWidth: 220,
    } as unknown as HTMLElement;

    vi.stubGlobal('window', {
      getComputedStyle: (el: HTMLElement) =>
        el === regionEl
          ? { paddingLeft: '10px', paddingRight: '10px' }
          : { fontSize: '34px' },
    });

    // First run measures, uses proportional ratio guess, and populates cache
    fitCardWord(wordEl, regionEl);
    const firstFontSize = parseFloat(wordEl.style.fontSize);
    expect(firstFontSize).toBeGreaterThanOrEqual(MIN_CARD_WORD_PX);
    expect(firstFontSize).toBeLessThanOrEqual(18.5);
    expect(tokenWidthsMeasured).toBeGreaterThan(0);
    expect(tokenWidthsMeasured).toBeLessThanOrEqual(12);

    // Second run with identical dimensions should hit cache with zero layout reads
    const countAfterFirst = tokenWidthsMeasured;
    wordEl.style.fontSize = '';
    fitCardWord(wordEl, regionEl);
    expect(tokenWidthsMeasured).toBe(countAfterFirst);
    expect(parseFloat(wordEl.style.fontSize)).toBe(firstFontSize);

    // Clearing cache forces re-measurement on next fit
    clearFitTextCache();
    wordEl.style.fontSize = '';
    fitCardWord(wordEl, regionEl);
    expect(tokenWidthsMeasured).toBeGreaterThan(countAfterFirst);
  });
});

describe('compositorAnim.ts helpers & motionPrefs.ts', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('runSpring and runFade fall back safely when el.animate is missing and stop previous handles', async () => {
    const fakeEl = { style: { transform: '', opacity: '' } } as unknown as HTMLElement;
    const cancelSpy = vi.fn();
    const prevHandle: CompositorAnimHandle = {
      finished: Promise.resolve(),
      stop: cancelSpy,
    };

    const springHandle = runSpring(
      fakeEl,
      { x: 0, y: 10, rot: 0, scale: 0.9, opacity: 0 },
      { x: 0, y: 0, rot: 0, scale: 1, opacity: 1 },
      { stiffness: 420, damping: 30 },
      { fill: 'forwards', cancel: prevHandle },
    );
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    await expect(springHandle.finished).resolves.toBeUndefined();
    expect(fakeEl.style.opacity).toBe('1');
    expect(() => springHandle.stop()).not.toThrow();

    const fadeHandle = runFade(fakeEl, 1, 0, 140);
    await expect(fadeHandle.finished).resolves.toBeUndefined();
    expect(fakeEl.style.opacity).toBe('0');
    expect(() => fadeHandle.stop()).not.toThrow();
  });

  it('runSpring and runFade delegate to WAAPI and cancel cleanly on stop()', () => {
    const cancel = vi.fn();
    const animate = vi.fn(() => ({
      finished: Promise.resolve(),
      cancel,
    }));
    const fakeEl = {
      style: { transform: '', opacity: '' },
      animate,
    } as unknown as HTMLElement;

    const handle = runFade(fakeEl, 0, 1, 200, 'ease-out');
    expect(animate).toHaveBeenCalledWith(
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: 200, easing: 'ease-out', fill: 'forwards' },
    );
    handle.stop();
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('motionPrefs caches a single MediaQueryList and updates live on change', async () => {
    const handlers: Array<(event: MediaQueryListEvent) => void> = [];
    const mql = {
      matches: false,
      addEventListener: vi.fn((event: string, cb: (ev: MediaQueryListEvent) => void) => {
        if (event === 'change') handlers.push(cb);
      }),
    };
    const matchMedia = vi.fn(() => mql);
    vi.stubGlobal('window', { matchMedia });

    const { prefersReducedMotion } = await import('../src/ui/motionPrefs');

    expect(prefersReducedMotion()).toBe(false);
    expect(prefersReducedMotion()).toBe(false);
    expect(matchMedia).toHaveBeenCalledTimes(1);

    handlers[0]?.({ matches: true } as MediaQueryListEvent);
    expect(prefersReducedMotion()).toBe(true);
    expect(matchMedia).toHaveBeenCalledTimes(1);
  });
});

describe('SoundManager.ts tiered preload & cached GainNode pool', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('preloads Tier 1 immediately, staggers Tier 2 in chunks of 2, and reuses GainNodes per gain level', async () => {
    vi.useFakeTimers();

    const createdGains: Array<{
      gain: { setValueAtTime: ReturnType<typeof vi.fn>; cancelScheduledValues: ReturnType<typeof vi.fn>; setTargetAtTime: ReturnType<typeof vi.fn> };
      connect: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
    }> = [];
    const createdSources: Array<{
      buffer: unknown;
      playbackRate: { setValueAtTime: ReturnType<typeof vi.fn> };
      connect: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
      start: ReturnType<typeof vi.fn>;
      onended: (() => void) | null;
    }> = [];

    class MockAudioContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      resume = vi.fn(() => Promise.resolve());
      createGain = vi.fn(() => {
        const node = {
          gain: {
            setValueAtTime: vi.fn(),
            cancelScheduledValues: vi.fn(),
            setTargetAtTime: vi.fn(),
          },
          connect: vi.fn(),
          disconnect: vi.fn(),
        };
        createdGains.push(node);
        return node;
      });
      createBufferSource = vi.fn(() => {
        const src = {
          buffer: null,
          playbackRate: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
          disconnect: vi.fn(),
          start: vi.fn(),
          onended: null as (() => void) | null,
        };
        createdSources.push(src);
        return src;
      });
      decodeAudioData = vi.fn(async () => ({ duration: 0.1 }));
    }

    const fetchCalls: string[] = [];
    vi.stubGlobal('window', { AudioContext: MockAudioContext });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        fetchCalls.push(url);
        return {
          ok: true,
          arrayBuffer: async () => new ArrayBuffer(8),
        };
      }),
    );

    const sm = new SoundManager();
    sm.init();

    // Immediately after init(), only Tier 1 ('ui', 'tick', 'start') should be requested
    expect(fetchCalls.map((u) => u.split('/').pop())).toEqual([
      'ui.mp3',
      'tick.mp3',
      'start.mp3',
    ]);

    // Flush macrotask + async chunk loop for Tier 2 (7 sounds -> chunks of 2, 2, 2, 1)
    await vi.runAllTimersAsync();
    expect(fetchCalls).toHaveLength(10);
    expect(fetchCalls.slice(3).map((u) => u.split('/').pop())).toEqual([
      'correct.mp3',
      'tabu.mp3',
      'pass.mp3',
      'flip.mp3',
      'undo.mp3',
      'nopass.mp3',
      'timeup.mp3',
    ]);

    // Play 'correct' (gain 0.82) x5 and 'tabu' (gain 0.85) x3
    const gainsBeforePlay = createdGains.length; // 1 (masterGain)
    expect(gainsBeforePlay).toBe(1);

    for (let i = 0; i < 5; i++) sm.playCorrect();
    for (let i = 0; i < 3; i++) sm.playTabu();

    // Only 2 cue GainNodes created (one for 0.82, one for 0.85) -> total 3 GainNodes
    expect(createdGains).toHaveLength(3);
    expect(createdSources).toHaveLength(8);

    // Firing onended disconnects the one-shot source, never the cached cue GainNodes
    createdSources.forEach((src) => src.onended?.());
    expect(createdGains[1].disconnect).not.toHaveBeenCalled();
    expect(createdGains[2].disconnect).not.toHaveBeenCalled();
  });
});

describe('v2.6 static bundle & CSS hygiene checks', () => {
  it('removes motion completely from package.json and src/', () => {
    const pkg = JSON.parse(readRepoFile('../package.json')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    expect(pkg.dependencies?.motion).toBeUndefined();
    expect(pkg.devDependencies?.motion).toBeUndefined();

    const srcRoot = path.resolve(new URL('../src', import.meta.url).pathname);
    for (const file of collectTsFiles(srcRoot)) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toMatch(/from\s+['"]motion['"]/);
    }
  });

  it('subsets fonts.css to latin and latin-ext only and imports it from main.css', () => {
    const fontsCss = readRepoFile('../src/styles/fonts.css');
    const mainCss = readRepoFile('../src/styles/main.css');

    const woff2Urls = [...fontsCss.matchAll(/url\(['"]?([^'")\s]+\.woff2)['"]?\)/g)].map(
      (m) => m[1],
    );
    expect(woff2Urls).toHaveLength(4);
    for (const url of woff2Urls) {
      expect(url).toMatch(/-(latin|latin-ext)-wght-normal\.woff2$/);
      expect(url).not.toMatch(/cyrillic|greek|vietnamese/i);
    }
    expect(mainCss).toContain('./fonts.css');
    expect(mainCss).not.toContain("@import '@fontsource-variable/");
  });

  it('removes backdrop-filter from overlays.css and uses central icons in CardStack.ts', () => {
    const overlaysCss = readRepoFile('../src/styles/components/overlays.css');
    const cardStackTs = readRepoFile('../src/ui/card/CardStack.ts');

    expect(overlaysCss).not.toContain('backdrop-filter');
    expect(cardStackTs).toContain("from '../icons'");
    expect(cardStackTs).not.toMatch(/from\s+['"]lucide['"]/);
  });
});
