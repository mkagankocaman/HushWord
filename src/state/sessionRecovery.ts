import type {
  ActionType,
  Card,
  GameState,
  Language,
  LastAction,
  SwipeDir,
  Team,
  TurnHistoryItem,
  TurnStats,
} from '../types';
import { readStorageWithMigration, removeStorage, writeStorage } from './storage';

export const ACTIVE_MATCH_KEY = 'hushword_active_match_v1';
export const ACTIVE_MATCH_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_FUTURE_CLOCK_SKEW_MS = 60_000;

export type ActiveMatchScreen = 'ready' | 'play' | 'summary';
export type SerializedInfinityNumber = number | 'infinity';

export interface ActiveMatchSnapshot {
  version: 1;
  savedAt: number;
  lang: Language;
  screen: ActiveMatchScreen;
  teams: Team[];
  currentTeamIndex: number;
  turnDescriberIdx: number | null;
  turnDuration: SerializedInfinityNumber;
  totalRounds: SerializedInfinityNumber;
  tabuPenalty: number;
  passLimit: SerializedInfinityNumber;
  currentRound: number;
  turnPassesLeft: SerializedInfinityNumber;
  turnStats: TurnStats;
  turnHistory: Array<{ cardId: number; type: ActionType }>;
  lastAction: { type: ActionType; cardId: number; swipeDir?: Exclude<SwipeDir, null> } | null;
  currentCardId: number | null;
  timeLeft: SerializedInfinityNumber;
  remainingMs: SerializedInfinityNumber;
  turnInitialTeamScore: number;
}

function serializeNumberOrInfinity(value: number): SerializedInfinityNumber {
  return value === Infinity ? 'infinity' : value;
}

function deserializeNumberOrInfinity(value: SerializedInfinityNumber): number {
  return value === 'infinity' ? Infinity : value;
}

function isValidNumberOrInfinity(value: unknown): value is SerializedInfinityNumber {
  return value === 'infinity' || (typeof value === 'number' && Number.isFinite(value));
}

function isValidActionType(value: unknown): value is ActionType {
  return value === 'correct' || value === 'tabu' || value === 'pass';
}

function isValidSwipeDir(value: unknown): value is Exclude<SwipeDir, null> {
  return value === 'correct' || value === 'forbidden' || value === 'pass';
}

function isActiveMatchScreen(screen: string): screen is ActiveMatchScreen {
  return screen === 'ready' || screen === 'play' || screen === 'summary';
}

function cloneTeams(teams: readonly Team[]): Team[] {
  return teams.map((team) => ({
    name: team.name,
    score: team.score,
    nextDescriberIdx: team.nextDescriberIdx,
    players: team.players.map((player) => ({
      name: player.name,
      stats: {
        correct: player.stats.correct,
        tabu: player.stats.tabu,
        pass: player.stats.pass,
        turns: player.stats.turns,
      },
    })),
  }));
}

function isValidTeam(raw: unknown): raw is Team {
  if (!raw || typeof raw !== 'object') return false;
  const team = raw as Record<string, unknown>;
  if (typeof team.name !== 'string') return false;
  if (typeof team.score !== 'number' || !Number.isFinite(team.score)) return false;
  if (typeof team.nextDescriberIdx !== 'number' || !Number.isInteger(team.nextDescriberIdx)) {
    return false;
  }
  if (!Array.isArray(team.players)) return false;

  for (const rawPlayer of team.players) {
    if (!rawPlayer || typeof rawPlayer !== 'object') return false;
    const player = rawPlayer as Record<string, unknown>;
    if (typeof player.name !== 'string') return false;
    if (!player.stats || typeof player.stats !== 'object') return false;
    const stats = player.stats as Record<string, unknown>;
    if (
      typeof stats.correct !== 'number' ||
      !Number.isFinite(stats.correct) ||
      typeof stats.tabu !== 'number' ||
      !Number.isFinite(stats.tabu) ||
      typeof stats.pass !== 'number' ||
      !Number.isFinite(stats.pass) ||
      typeof stats.turns !== 'number' ||
      !Number.isFinite(stats.turns)
    ) {
      return false;
    }
  }
  return true;
}

function isValidSnapshot(raw: unknown): raw is ActiveMatchSnapshot {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Record<string, unknown>;

  if (s.version !== 1) return false;
  if (typeof s.savedAt !== 'number' || !Number.isFinite(s.savedAt)) return false;
  if (s.lang !== 'tr' && s.lang !== 'en') return false;
  if (typeof s.screen !== 'string' || !isActiveMatchScreen(s.screen)) return false;

  if (!Array.isArray(s.teams) || s.teams.length < 2 || !s.teams.every(isValidTeam)) {
    return false;
  }

  if (
    typeof s.currentTeamIndex !== 'number' ||
    !Number.isInteger(s.currentTeamIndex) ||
    s.currentTeamIndex < 0 ||
    s.currentTeamIndex >= s.teams.length
  ) {
    return false;
  }

  if (
    s.turnDescriberIdx !== null &&
    (typeof s.turnDescriberIdx !== 'number' || !Number.isInteger(s.turnDescriberIdx))
  ) {
    return false;
  }

  if (
    !isValidNumberOrInfinity(s.turnDuration) ||
    !isValidNumberOrInfinity(s.totalRounds) ||
    !isValidNumberOrInfinity(s.passLimit) ||
    !isValidNumberOrInfinity(s.turnPassesLeft) ||
    !isValidNumberOrInfinity(s.timeLeft) ||
    !isValidNumberOrInfinity(s.remainingMs)
  ) {
    return false;
  }

  if (
    typeof s.tabuPenalty !== 'number' ||
    !Number.isFinite(s.tabuPenalty) ||
    typeof s.currentRound !== 'number' ||
    !Number.isFinite(s.currentRound) ||
    typeof s.turnInitialTeamScore !== 'number' ||
    !Number.isFinite(s.turnInitialTeamScore)
  ) {
    return false;
  }

  if (!s.turnStats || typeof s.turnStats !== 'object') return false;
  const stats = s.turnStats as Record<string, unknown>;
  if (
    typeof stats.correct !== 'number' ||
    !Number.isFinite(stats.correct) ||
    typeof stats.tabu !== 'number' ||
    !Number.isFinite(stats.tabu)
  ) {
    return false;
  }

  if (!Array.isArray(s.turnHistory)) return false;
  for (const item of s.turnHistory) {
    if (!item || typeof item !== 'object') return false;
    const entry = item as Record<string, unknown>;
    if (typeof entry.cardId !== 'number' || !Number.isInteger(entry.cardId)) return false;
    if (!isValidActionType(entry.type)) return false;
  }

  if (s.lastAction !== null) {
    if (!s.lastAction || typeof s.lastAction !== 'object') return false;
    const last = s.lastAction as Record<string, unknown>;
    if (!isValidActionType(last.type)) return false;
    if (typeof last.cardId !== 'number' || !Number.isInteger(last.cardId)) return false;
    if (last.swipeDir !== undefined && !isValidSwipeDir(last.swipeDir)) return false;
  }

  if (
    s.currentCardId !== null &&
    (typeof s.currentCardId !== 'number' || !Number.isInteger(s.currentCardId))
  ) {
    return false;
  }

  return true;
}

/**
 * Serializes the live GameState into a lightweight, JSON-safe snapshot when a match
 * is active (`ready`, `play`, or `summary`). Returns `null` for `setup` or `gameover`.
 */
export function serializeActiveMatch(
  state: GameState,
  nowMs = Date.now(),
): ActiveMatchSnapshot | null {
  if (!isActiveMatchScreen(state.currentScreen) || state.teams.length < 2) {
    return null;
  }

  let remainingMs = state.remainingMs;
  let timeLeft = state.timeLeft;

  // Freeze live millisecond timer relative to nowMs if actively counting down
  if (
    state.currentScreen === 'play' &&
    !state.isPaused &&
    state.turnEndTime > 0 &&
    state.turnDuration !== Infinity &&
    Number.isFinite(state.turnDuration)
  ) {
    remainingMs = Math.max(0, state.turnEndTime - nowMs);
    timeLeft = Math.max(0, Math.ceil(remainingMs / 1000));
  }

  return {
    version: 1,
    savedAt: nowMs,
    lang: state.currentLanguage,
    screen: state.currentScreen,
    teams: cloneTeams(state.teams),
    currentTeamIndex: state.currentTeamIndex,
    turnDescriberIdx: state.turnDescriberIdx,
    turnDuration: serializeNumberOrInfinity(state.turnDuration),
    totalRounds: serializeNumberOrInfinity(state.totalRounds),
    tabuPenalty: state.tabuPenalty,
    passLimit: serializeNumberOrInfinity(state.passLimit),
    currentRound: state.currentRound,
    turnPassesLeft: serializeNumberOrInfinity(state.turnPassesLeft),
    turnStats: {
      correct: state.turnStats.correct,
      tabu: state.turnStats.tabu,
    },
    turnHistory: state.turnHistory.map((item) => ({
      cardId: item.card.id,
      type: item.type,
    })),
    lastAction: state.lastAction
      ? {
          type: state.lastAction.type,
          cardId: state.lastAction.card.id,
          ...(state.lastAction.swipeDir !== undefined
            ? { swipeDir: state.lastAction.swipeDir }
            : {}),
        }
      : null,
    currentCardId: state.currentCard ? state.currentCard.id : null,
    timeLeft: serializeNumberOrInfinity(timeLeft),
    remainingMs: serializeNumberOrInfinity(remainingMs),
    turnInitialTeamScore: state.turnInitialTeamScore,
  };
}

export function clearActiveMatchSnapshot(): void {
  removeStorage(ACTIVE_MATCH_KEY);
}

export function saveActiveMatchSnapshot(state: GameState, nowMs = Date.now()): void {
  const snapshot = serializeActiveMatch(state, nowMs);
  if (!snapshot) {
    clearActiveMatchSnapshot();
    return;
  }
  writeStorage(ACTIVE_MATCH_KEY, JSON.stringify(snapshot));
}

export function loadActiveMatchSnapshot(nowMs = Date.now()): ActiveMatchSnapshot | null {
  const raw = readStorageWithMigration(ACTIVE_MATCH_KEY);
  if (!raw) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    clearActiveMatchSnapshot();
    return null;
  }

  if (!isValidSnapshot(parsed)) {
    clearActiveMatchSnapshot();
    return null;
  }

  const ageMs = nowMs - parsed.savedAt;
  if (ageMs > ACTIVE_MATCH_TTL_MS || parsed.savedAt > nowMs + MAX_FUTURE_CLOCK_SKEW_MS) {
    clearActiveMatchSnapshot();
    return null;
  }

  return parsed;
}

/**
 * Restores a validated ActiveMatchSnapshot into `state` using `rawCards` to rehydrate
 * Card references. Forces a safe manual pause whenever restoring into `'play'`.
 */
export function restoreActiveMatchIntoState(
  snapshot: ActiveMatchSnapshot,
  rawCards: readonly Card[],
  state: GameState,
): boolean {
  if (!isValidSnapshot(snapshot)) return false;

  const cardMap = new Map<number, Card>();
  for (const card of rawCards) {
    cardMap.set(card.id, card);
  }

  state.currentLanguage = snapshot.lang;
  state.currentScreen = snapshot.screen;
  state.teams = cloneTeams(snapshot.teams);
  state.currentTeamIndex = snapshot.currentTeamIndex;
  state.turnDescriberIdx = snapshot.turnDescriberIdx;
  state.turnDuration = deserializeNumberOrInfinity(snapshot.turnDuration);
  state.totalRounds = deserializeNumberOrInfinity(snapshot.totalRounds);
  state.tabuPenalty = snapshot.tabuPenalty;
  state.passLimit = deserializeNumberOrInfinity(snapshot.passLimit);
  state.currentRound = snapshot.currentRound;
  state.turnPassesLeft = deserializeNumberOrInfinity(snapshot.turnPassesLeft);
  state.turnStats = {
    correct: snapshot.turnStats.correct,
    tabu: snapshot.turnStats.tabu,
  };
  state.turnInitialTeamScore = snapshot.turnInitialTeamScore;
  state.timeLeft = deserializeNumberOrInfinity(snapshot.timeLeft);
  state.remainingMs = deserializeNumberOrInfinity(snapshot.remainingMs);

  const restoredCard =
    snapshot.currentCardId !== null ? (cardMap.get(snapshot.currentCardId) ?? null) : null;
  state.currentCard = restoredCard;
  if (restoredCard) {
    state.availableCards = state.availableCards.filter((card) => card.id !== restoredCard.id);
  }

  const restoredHistory: TurnHistoryItem[] = [];
  for (const entry of snapshot.turnHistory) {
    const card = cardMap.get(entry.cardId);
    if (card) {
      restoredHistory.push({ card, type: entry.type });
    }
  }
  state.turnHistory = restoredHistory;

  let restoredLastAction: LastAction | null = null;
  if (snapshot.lastAction) {
    const card = cardMap.get(snapshot.lastAction.cardId);
    if (card) {
      restoredLastAction = {
        type: snapshot.lastAction.type,
        card,
        ...(snapshot.lastAction.swipeDir !== undefined
          ? { swipeDir: snapshot.lastAction.swipeDir }
          : {}),
      };
    }
  }
  state.lastAction = restoredLastAction;

  // Always land on a safe paused state when recovering an active turn so the card stays hidden
  state.isPaused = snapshot.screen === 'play';
  state.pauseReason = snapshot.screen === 'play' ? 'manual' : 'none';
  state.isAnimating = false;
  state.turnEndTime = 0;
  state.lastTickedSecond = state.timeLeft;

  return true;
}
