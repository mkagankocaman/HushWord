import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTeam, gameState } from '../src/state/gameState';
import {
  ACTIVE_MATCH_KEY,
  ACTIVE_MATCH_TTL_MS,
  clearActiveMatchSnapshot,
  loadActiveMatchSnapshot,
  restoreActiveMatchIntoState,
  saveActiveMatchSnapshot,
  serializeActiveMatch,
} from '../src/state/sessionRecovery';
import type { Card, GameState } from '../src/types';
import {
  dismissSplash,
  hideSplashImmediately,
  revealSplashContent,
  startSplashProgress,
} from '../src/ui/screens/splash';

function readRepoFile(relFromTests: string): string {
  const proc = (
    globalThis as unknown as {
      process: {
        getBuiltinModule: (id: string) => {
          readFileSync: (fileUrl: URL, encoding: 'utf8') => string;
        };
      };
    }
  ).process;
  const fs = proc.getBuiltinModule('node:fs');
  return fs.readFileSync(new URL(relFromTests, import.meta.url), 'utf8');
}

function extractCssBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  return match?.[1] ?? '';
}

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

const makeCard = (id: number): Card => ({
  id,
  word: `WORD_${id}`,
  forbidden: ['F1', 'F2', 'F3', 'F4', 'F5'],
});

function createTestGameState(overrides: Partial<GameState> = {}): GameState {
  const cards = [makeCard(1), makeCard(2), makeCard(3), makeCard(4), makeCard(5)];
  return {
    currentLanguage: 'tr',
    currentScreen: 'play',
    teams: [
      createTeam('Aslanlar', ['Ali', 'Ayşe']),
      createTeam('Kaplanlar', ['Can', 'Deniz']),
    ],
    currentTeamIndex: 0,
    turnDescriberIdx: 1,
    turnDuration: 60,
    totalRounds: 3,
    tabuPenalty: 1,
    passLimit: 3,
    currentRound: 2,
    rawCards: cards,
    availableCards: [...cards],
    playedCardIds: new Set<number>([1]),
    currentCard: cards[2],
    turnPassesLeft: 2,
    turnStats: { correct: 3, tabu: 1 },
    turnHistory: [
      { card: cards[0], type: 'correct' },
      { card: cards[1], type: 'tabu' },
    ],
    lastAction: { type: 'tabu', card: cards[1], swipeDir: 'forbidden' },
    timeLeft: 42,
    remainingMs: 41_500,
    lastTickedSecond: 42,
    turnEndTime: 0,
    turnInitialTeamScore: 5,
    pauseReason: 'none',
    isPaused: false,
    isAnimating: false,
    ...overrides,
  };
}

describe('HushWord v2.8 — sessionRecovery.ts', () => {
  const originalLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: originalLocalStorage,
      configurable: true,
      writable: true,
    });
  });

  it('round-trips Infinity values across serialize, storage, load, and restore', () => {
    const state = createTestGameState();
    state.turnDuration = Infinity;
    state.totalRounds = Infinity;
    state.passLimit = Infinity;
    state.turnPassesLeft = Infinity;
    state.remainingMs = Infinity;
    state.timeLeft = Infinity;

    const nowMs = 1_700_000_000_000;
    const snapshot = serializeActiveMatch(state, nowMs);
    expect(snapshot).not.toBeNull();
    expect(snapshot!.turnDuration).toBe('infinity');
    expect(snapshot!.totalRounds).toBe('infinity');
    expect(snapshot!.passLimit).toBe('infinity');
    expect(snapshot!.turnPassesLeft).toBe('infinity');
    expect(snapshot!.remainingMs).toBe('infinity');
    expect(snapshot!.timeLeft).toBe('infinity');

    saveActiveMatchSnapshot(state, nowMs);
    const loaded = loadActiveMatchSnapshot(nowMs + 10_000);
    expect(loaded).not.toBeNull();

    const target = createTestGameState();
    target.turnDuration = 30;
    target.totalRounds = 2;
    target.passLimit = 1;
    target.turnPassesLeft = 1;
    target.remainingMs = 10_000;
    target.timeLeft = 10;

    expect(restoreActiveMatchIntoState(loaded!, state.rawCards, target)).toBe(true);
    expect(target.turnDuration).toBe(Infinity);
    expect(target.totalRounds).toBe(Infinity);
    expect(target.passLimit).toBe(Infinity);
    expect(target.turnPassesLeft).toBe(Infinity);
    expect(target.remainingMs).toBe(Infinity);
    expect(target.timeLeft).toBe(Infinity);
  });

  it('freezes exact live remainingMs and timeLeft from turnEndTime - nowMs when playing unpaused', () => {
    const state = createTestGameState();
    const nowMs = 1_700_000_000_000;
    state.currentScreen = 'play';
    state.isPaused = false;
    state.turnDuration = 60;
    state.turnEndTime = nowMs + 23_450;

    const snapshot = serializeActiveMatch(state, nowMs);
    expect(snapshot).not.toBeNull();
    expect(snapshot!.remainingMs).toBe(23_450);
    expect(snapshot!.timeLeft).toBe(24);

    // Clamps to 0 if turnEndTime already passed
    const expiredTimerSnapshot = serializeActiveMatch(state, nowMs + 30_000);
    expect(expiredTimerSnapshot!.remainingMs).toBe(0);
    expect(expiredTimerSnapshot!.timeLeft).toBe(0);
  });

  it('auto-clears expired snapshots (> 2h TTL), future clock-skewed snapshots, and corrupt JSON', () => {
    const state = createTestGameState();
    const savedAt = 1_700_000_000_000;
    saveActiveMatchSnapshot(state, savedAt);

    // Exactly at 2h TTL boundary is still valid
    expect(loadActiveMatchSnapshot(savedAt + ACTIVE_MATCH_TTL_MS)).not.toBeNull();

    // 1ms past 2h TTL expires & clears storage
    expect(loadActiveMatchSnapshot(savedAt + ACTIVE_MATCH_TTL_MS + 1)).toBeNull();
    expect(localStorage.getItem(ACTIVE_MATCH_KEY)).toBeNull();

    // Future clock skew (> 60s ahead) clears storage
    saveActiveMatchSnapshot(state, savedAt + 120_000);
    expect(loadActiveMatchSnapshot(savedAt)).toBeNull();
    expect(localStorage.getItem(ACTIVE_MATCH_KEY)).toBeNull();

    // Corrupt JSON resilience
    localStorage.setItem(ACTIVE_MATCH_KEY, '{broken-json');
    expect(loadActiveMatchSnapshot(savedAt)).toBeNull();
    expect(localStorage.getItem(ACTIVE_MATCH_KEY)).toBeNull();

    // Invalid shape resilience
    localStorage.setItem(ACTIVE_MATCH_KEY, JSON.stringify({ version: 1, savedAt, teams: [] }));
    expect(loadActiveMatchSnapshot(savedAt)).toBeNull();
    expect(localStorage.getItem(ACTIVE_MATCH_KEY)).toBeNull();
  });

  it('restores play screen safely paused, removes currentCard from availableCards, and restores turnHistory + lastAction', () => {
    const state = createTestGameState();
    state.teams[0].score = 12;
    state.teams[0].players[1].stats = { correct: 4, tabu: 1, pass: 2, turns: 1 };
    state.teams[0].nextDescriberIdx = 1;
    state.isPaused = false;
    state.pauseReason = 'none';
    state.turnEndTime = 1_700_000_030_000;

    const nowMs = 1_700_000_000_000;
    saveActiveMatchSnapshot(state, nowMs);
    const loaded = loadActiveMatchSnapshot(nowMs + 5_000)!;
    expect(loaded).not.toBeNull();

    const target = createTestGameState({
      currentLanguage: 'en',
      currentScreen: 'setup',
      availableCards: state.rawCards.map((c) => ({ ...c })),
      currentCard: null,
      turnHistory: [],
      lastAction: null,
      isPaused: false,
      pauseReason: 'none',
      isAnimating: true,
      turnEndTime: 999_999,
    });

    expect(restoreActiveMatchIntoState(loaded, state.rawCards, target)).toBe(true);
    expect(target.currentLanguage).toBe('tr');
    expect(target.currentScreen).toBe('play');
    expect(target.isPaused).toBe(true);
    expect(target.pauseReason).toBe('manual');
    expect(target.isAnimating).toBe(false);
    expect(target.turnEndTime).toBe(0);
    expect(target.remainingMs).toBe(30_000);
    expect(target.timeLeft).toBe(30);
    expect(target.lastTickedSecond).toBe(30);

    // currentCard (id 3) is restored and excluded from availableCards
    expect(target.currentCard?.id).toBe(3);
    expect(target.availableCards.some((c) => c.id === 3)).toBe(false);

    // turnHistory & lastAction restored from rawCards
    expect(target.turnHistory.map((h) => [h.card.id, h.type])).toEqual([
      [1, 'correct'],
      [2, 'tabu'],
    ]);
    expect(target.lastAction?.card.id).toBe(2);
    expect(target.lastAction?.type).toBe('tabu');
    expect(target.lastAction?.swipeDir).toBe('forbidden');

    // Teams & player stats deep-cloned cleanly
    expect(target.teams[0].score).toBe(12);
    expect(target.teams[0].players[1].stats).toEqual({
      correct: 4,
      tabu: 1,
      pass: 2,
      turns: 1,
    });
    expect(target.teams).not.toBe(loaded.teams);
  });

  it('restores ready & summary screens unpaused, returns null for setup/gameover, and cleans up via clearActiveMatchSnapshot', () => {
    const state = createTestGameState();
    const nowMs = 1_700_000_000_000;

    // Ready screen
    state.currentScreen = 'ready';
    state.currentCard = null;
    state.turnHistory = [];
    state.lastAction = null;
    saveActiveMatchSnapshot(state, nowMs);
    const readySnap = loadActiveMatchSnapshot(nowMs + 1000)!;
    const readyTarget = createTestGameState();
    expect(restoreActiveMatchIntoState(readySnap, state.rawCards, readyTarget)).toBe(true);
    expect(readyTarget.currentScreen).toBe('ready');
    expect(readyTarget.isPaused).toBe(false);
    expect(readyTarget.pauseReason).toBe('none');

    // Summary screen
    state.currentScreen = 'summary';
    state.turnHistory = [{ card: state.rawCards[0], type: 'correct' }];
    saveActiveMatchSnapshot(state, nowMs);
    const summarySnap = loadActiveMatchSnapshot(nowMs + 1000)!;
    const summaryTarget = createTestGameState();
    expect(restoreActiveMatchIntoState(summarySnap, state.rawCards, summaryTarget)).toBe(true);
    expect(summaryTarget.currentScreen).toBe('summary');
    expect(summaryTarget.isPaused).toBe(false);
    expect(summaryTarget.pauseReason).toBe('none');
    expect(summaryTarget.turnHistory).toHaveLength(1);

    // Setup & Game Over serialize to null and clear any stored snapshot
    state.currentScreen = 'setup';
    expect(serializeActiveMatch(state, nowMs)).toBeNull();
    saveActiveMatchSnapshot(state, nowMs);
    expect(localStorage.getItem(ACTIVE_MATCH_KEY)).toBeNull();

    state.currentScreen = 'ready';
    saveActiveMatchSnapshot(state, nowMs);
    expect(localStorage.getItem(ACTIVE_MATCH_KEY)).not.toBeNull();

    state.currentScreen = 'gameover';
    expect(serializeActiveMatch(state, nowMs)).toBeNull();
    saveActiveMatchSnapshot(state, nowMs);
    expect(localStorage.getItem(ACTIVE_MATCH_KEY)).toBeNull();

    // Direct clearActiveMatchSnapshot cleanup
    state.currentScreen = 'play';
    saveActiveMatchSnapshot(state, nowMs);
    expect(localStorage.getItem(ACTIVE_MATCH_KEY)).not.toBeNull();
    clearActiveMatchSnapshot();
    expect(localStorage.getItem(ACTIVE_MATCH_KEY)).toBeNull();
    expect(gameState).toBeDefined();
  });
});

describe('HushWord v2.8 — splash.ts reveal & immediate hide helpers', () => {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(globalThis, 'document', {
      value: originalDocument,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it('revealSplashContent marks .splash-inner as is-ready and hideSplashImmediately cancels timers/animations and hides #splash-screen', () => {
    vi.useFakeTimers();

    const makeClassList = () => {
      const tokens = new Set<string>();
      return {
        add: (...names: string[]) => names.forEach((n) => tokens.add(n)),
        remove: (...names: string[]) => names.forEach((n) => tokens.delete(n)),
        contains: (name: string) => tokens.has(name),
      };
    };

    const splashInner = {
      classList: makeClassList(),
    };
    const splashBarFill = {
      style: { transform: '' },
      animate: vi.fn(() => ({
        finished: new Promise<void>(() => {}),
        cancel: vi.fn(),
        pause: vi.fn(),
        play: vi.fn(),
      })),
    };
    const splashScreen = {
      style: { pointerEvents: '' },
      classList: makeClassList(),
      querySelector: (selector: string) => (selector === '.splash-inner' ? splashInner : null),
      animate: vi.fn(() => ({
        finished: new Promise<void>(() => {}),
        cancel: vi.fn(),
        pause: vi.fn(),
        play: vi.fn(),
      })),
    };

    Object.defineProperty(globalThis, 'document', {
      value: {
        getElementById: (id: string) => {
          if (id === 'splash-screen') return splashScreen;
          if (id === 'splash-bar-fill') return splashBarFill;
          return null;
        },
      },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: {
        setTimeout: globalThis.setTimeout.bind(globalThis),
        clearTimeout: globalThis.clearTimeout.bind(globalThis),
        matchMedia: () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }),
      },
      configurable: true,
      writable: true,
    });

    revealSplashContent();
    expect(splashInner.classList.contains('is-ready')).toBe(true);

    startSplashProgress();
    dismissSplash(850);
    hideSplashImmediately();

    expect(splashScreen.classList.contains('hidden')).toBe(true);
    expect(splashScreen.style.pointerEvents).toBe('none');

    // Advancing timers past dismiss delay must not re-run any stale dismiss animation
    vi.advanceTimersByTime(2000);
    expect(splashScreen.animate).not.toHaveBeenCalled();
  });
});

describe('HushWord v2.8 — Static CSS & Vercel header hygiene', () => {
  it('sets font-display: block on all 4 font-face rules in fonts.css with zero swap', () => {
    const fontsCss = readRepoFile('../src/styles/fonts.css');
    const blockMatches = fontsCss.match(/font-display:\s*block;/g) ?? [];
    expect(blockMatches).toHaveLength(4);
    expect(fontsCss).not.toContain('font-display: swap');
  });

  it('preserves security headers on /(.*) and adds immutable/long-lived cache rules in vercel.json', () => {
    const raw = readRepoFile('../vercel.json');
    const parsed = JSON.parse(raw) as {
      headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };

    const rootRule = parsed.headers.find((h) => h.source === '/(.*)');
    expect(rootRule).toBeDefined();
    expect(rootRule!.headers.some((h) => h.key === 'Content-Security-Policy')).toBe(true);

    const assetsRule = parsed.headers.find((h) => h.source === '/assets/(.*)');
    expect(assetsRule).toBeDefined();
    expect(
      assetsRule!.headers.find((h) => h.key === 'Cache-Control')?.value,
    ).toContain('immutable');

    const soundsRule = parsed.headers.find((h) => h.source === '/sounds/(.*)');
    expect(soundsRule).toBeDefined();
    expect(
      soundsRule!.headers.find((h) => h.key === 'Cache-Control')?.value,
    ).toContain('max-age=604800');
  });

  it('configures splash fade-in, countdown GPU hints, and clean display titles in overlays.css & screens.css', () => {
    const overlaysCss = readRepoFile('../src/styles/components/overlays.css');
    const screensCss = readRepoFile('../src/styles/screens/screens.css');

    const splashInner = extractCssBlock(overlaysCss, '.splash-inner');
    expect(splashInner).toContain('opacity: 0');
    const splashReady = extractCssBlock(overlaysCss, '.splash-inner.is-ready');
    expect(splashReady).toContain('opacity: 1');

    const countdownNumber = extractCssBlock(overlaysCss, '.countdown-number-text');
    expect(countdownNumber).toContain('will-change: transform, opacity');
    expect(countdownNumber).toContain('backface-visibility: hidden');

    const countdownOverlay = extractCssBlock(overlaysCss, '.countdown-overlay');
    expect(countdownOverlay).toContain('touch-action: none');
    expect(countdownOverlay).toContain('overscroll-behavior: none');

    expect(extractCssBlock(overlaysCss, '.pause-overlay')).toContain('overscroll-behavior-y: contain');
    expect(overlaysCss).not.toContain('font-variation-settings');
    expect(screensCss).not.toContain('font-variation-settings');
  });

  it('locks pull-to-refresh on card deck stage & containers and isolates scrollable panels', () => {
    const deckCss = readRepoFile('../src/styles/components/card-deck.css');
    const screensCss = readRepoFile('../src/styles/screens/screens.css');

    for (const block of [
      extractCssBlock(deckCss, '.deck'),
      extractCssBlock(deckCss, '.deck-stage'),
      extractCssBlock(screensCss, '.card-main-container'),
    ]) {
      expect(block).toContain('touch-action: none');
      expect(block).toContain('overscroll-behavior: none');
    }

    for (const block of [
      extractCssBlock(screensCss, '.setup-form-panel'),
      extractCssBlock(screensCss, '.summary-history-list'),
      extractCssBlock(screensCss, '.gameover-content-scroll'),
    ]) {
      expect(block).toContain('overscroll-behavior-y: contain');
    }
  });
});
