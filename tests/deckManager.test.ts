import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Card } from '../src/types';
import {
  drawNextCard,
  flushPlayedCardsSave,
  getRemainingCount,
  initDeckPool,
  loadAndInitDeck,
  markCardAsPlayed,
  returnCardToDeck,
  unmarkCardAsPlayed,
} from '../src/deck/deckManager';
import { gameState } from '../src/state/gameState';
import { LEGACY_STORAGE_KEYS, STORAGE_KEYS } from '../src/state/storage';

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

const SAMPLE_CARDS: Card[] = [
  { id: 1, word: 'ALPHA', forbidden: ['A', 'B', 'C', 'D', 'E'] },
  { id: 2, word: 'BETA', forbidden: ['A', 'B', 'C', 'D', 'E'] },
  { id: 3, word: 'GAMMA', forbidden: ['A', 'B', 'C', 'D', 'E'] },
];

describe('deckManager', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
    gameState.currentLanguage = 'en';
    gameState.rawCards = [];
    gameState.availableCards = [];
    gameState.playedCardIds = new Set<number>();
    gameState.currentCard = null;
  });

  afterEach(() => {
    flushPlayedCardsSave();
    vi.useRealTimers();
  });

  it('loads Turkish and English JSON decks dynamically with expected counts', async () => {
    const trCards = await loadAndInitDeck('tr', true);
    expect(trCards).toHaveLength(483);
    expect(getRemainingCount()).toBe(483);

    const enCards = await loadAndInitDeck('en', true);
    expect(enCards).toHaveLength(50);
    expect(getRemainingCount()).toBe(50);
  });

  it('draws unique cards and decrements remaining count', () => {
    gameState.rawCards = [...SAMPLE_CARDS];
    initDeckPool(true);

    const drawnIds = new Set<number>();
    for (let i = 0; i < SAMPLE_CARDS.length; i++) {
      const card = drawNextCard();
      expect(card).not.toBeNull();
      drawnIds.add(card!.id);
    }

    expect(drawnIds.size).toBe(SAMPLE_CARDS.length);
    expect(getRemainingCount()).toBe(0);
  });

  it('debounces played card persistence and flushes cleanly on demand or timeout', () => {
    gameState.currentLanguage = 'tr';
    gameState.rawCards = [...SAMPLE_CARDS];
    initDeckPool(true);

    markCardAsPlayed(SAMPLE_CARDS[0]);
    // Debounced: not synchronously written on Frame 0
    expect(localStorage.getItem(`${STORAGE_KEYS.PLAYED_CARDS_PREFIX}tr`)).toBeNull();

    // Flushing persists immediately
    flushPlayedCardsSave();
    expect(localStorage.getItem(`${STORAGE_KEYS.PLAYED_CARDS_PREFIX}tr`)).toBe('[1]');

    // Marking another card writes after 250ms debounce
    markCardAsPlayed(SAMPLE_CARDS[1]);
    expect(localStorage.getItem(`${STORAGE_KEYS.PLAYED_CARDS_PREFIX}tr`)).toBe('[1]');
    vi.advanceTimersByTime(250);
    expect(localStorage.getItem(`${STORAGE_KEYS.PLAYED_CARDS_PREFIX}tr`)).toBe('[1,2]');

    initDeckPool(false);
    expect(getRemainingCount()).toBe(1);
    expect(gameState.availableCards.map((c) => c.id)).toEqual([3]);

    // Language isolation: EN deck is unaffected by TR played history
    gameState.currentLanguage = 'en';
    initDeckPool(false);
    expect(getRemainingCount()).toBe(3);
  });

  it('supports undo by unmarking played card and returning current card to deck', () => {
    gameState.rawCards = [...SAMPLE_CARDS];
    initDeckPool(true);

    const first = drawNextCard()!;
    markCardAsPlayed(first);
    const second = drawNextCard()!;
    expect(getRemainingCount()).toBe(1);

    unmarkCardAsPlayed(first);
    returnCardToDeck(second);

    expect(gameState.playedCardIds.has(first.id)).toBe(false);
    expect(getRemainingCount()).toBe(2);
    expect(gameState.availableCards.some((c) => c.id === second.id)).toBe(true);

    // Returning the same card twice should not duplicate it
    returnCardToDeck(second);
    expect(getRemainingCount()).toBe(2);
  });

  it('auto-resets the deck when all cards have been marked played', () => {
    gameState.rawCards = [...SAMPLE_CARDS];
    initDeckPool(true);

    SAMPLE_CARDS.forEach((c) => markCardAsPlayed(c));
    gameState.availableCards = [];

    const recycled = drawNextCard();
    expect(recycled).not.toBeNull();
    expect(gameState.playedCardIds.size).toBe(0);
    expect(getRemainingCount()).toBe(SAMPLE_CARDS.length - 1);
  });

  it('migrates legacy taboo_played_card_ids storage key transparently', () => {
    localStorage.setItem(`${LEGACY_STORAGE_KEYS.PLAYED_CARDS_PREFIX}en`, JSON.stringify([2]));
    gameState.currentLanguage = 'en';
    gameState.rawCards = [...SAMPLE_CARDS];

    initDeckPool(false);

    expect(getRemainingCount()).toBe(2);
    expect(gameState.availableCards.map((c) => c.id)).not.toContain(2);
    expect(localStorage.getItem(`${STORAGE_KEYS.PLAYED_CARDS_PREFIX}en`)).toBe('[2]');
    expect(localStorage.getItem(`${LEGACY_STORAGE_KEYS.PLAYED_CARDS_PREFIX}en`)).toBeNull();
  });
});
