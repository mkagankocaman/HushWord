import type { Card, Language } from '../types';
import { gameState } from '../state/gameState';
import { clearPlayedCardIds, loadPlayedCardIds, savePlayedCardIds } from '../state/storage';

type DeckCountListener = (remaining: number) => void;

const deckCountListeners = new Set<DeckCountListener>();

function notifyDeckCount(): void {
  const count = getRemainingCount();
  deckCountListeners.forEach((cb) => cb(count));
}

export function subscribeDeckCount(listener: DeckCountListener): () => void {
  deckCountListeners.add(listener);
  return () => {
    deckCountListeners.delete(listener);
  };
}

/**
 * Dynamically imports the JSON card deck for the requested language
 * and initializes the shuffled unplayed pool.
 */
export async function loadAndInitDeck(lang: Language, forceReset = false): Promise<Card[]> {
  gameState.currentLanguage = lang;
  const mod = lang === 'tr' ? await import('../decks/tr.json') : await import('../decks/en.json');
  const cards = (mod.default ?? mod) as Card[];
  gameState.rawCards = Array.isArray(cards) ? [...cards] : [];
  return initDeckPool(forceReset, lang);
}

/**
 * Rebuilds the shuffled available card pool from rawCards, filtering out
 * previously played IDs for the active language (auto-resetting if exhausted).
 */
export function initDeckPool(forceReset = false, lang: Language = gameState.currentLanguage): Card[] {
  if (forceReset) {
    clearPlayedCardIds(lang);
    gameState.playedCardIds = new Set<number>();
  } else {
    gameState.playedCardIds = loadPlayedCardIds(lang);
  }

  const all = gameState.rawCards || [];
  let pool = all.filter((card) => !gameState.playedCardIds.has(card.id));

  // Automatically reset the deck if all cards in this language have been played
  if (pool.length === 0 && all.length > 0) {
    gameState.playedCardIds.clear();
    clearPlayedCardIds(lang);
    pool = [...all];
  }

  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  gameState.availableCards = pool;
  notifyDeckCount();
  return pool;
}

/**
 * Pops the next card from the shuffled deck pool, automatically recycling
 * the deck if no cards remain.
 */
export function drawNextCard(): Card | null {
  if (gameState.availableCards.length === 0 && gameState.rawCards.length > 0) {
    initDeckPool(false);
  }

  const next = gameState.availableCards.pop() ?? null;
  gameState.currentCard = next;
  notifyDeckCount();
  return next;
}

/**
 * Returns an unplayed card back to the top of the available deck (e.g. on Undo).
 */
export function returnCardToDeck(card: Card | null): void {
  if (!card) return;
  const alreadyInPool = gameState.availableCards.some((c) => c.id === card.id);
  if (!alreadyInPool) {
    gameState.availableCards.push(card);
    notifyDeckCount();
  }
}

export function markCardAsPlayed(card: Card | null): void {
  if (!card || !Number.isInteger(card.id)) return;
  gameState.playedCardIds.add(card.id);
  savePlayedCardIds(gameState.currentLanguage, gameState.playedCardIds);
  notifyDeckCount();
}

export function unmarkCardAsPlayed(card: Card | null): void {
  if (!card || !Number.isInteger(card.id)) return;
  gameState.playedCardIds.delete(card.id);
  savePlayedCardIds(gameState.currentLanguage, gameState.playedCardIds);
  notifyDeckCount();
}

export function getRemainingCount(): number {
  return gameState.availableCards.length;
}
