import type { ActionType, Card, PauseReason, Player, SwipeDir, TimerRunState } from '../types';
import { soundManager } from '../audio/SoundManager';
import { drawNextCard, markCardAsPlayed, returnCardToDeck, unmarkCardAsPlayed } from '../deck/deckManager';
import { haptics } from '../platform/haptics';
import { releaseWakeLock, requestWakeLock } from '../platform/wakeLock';
import { gameState } from '../state/gameState';
import {
  findNextEligibleDescriberIdx,
  getEligibleDescriberIndices,
  recalculateActiveTeamScore,
} from './scoring';
import { pauseTurnTimer, startTurnTimer, stopCountdown, stopTurnTimer } from './timer';

export interface TurnCallbacks {
  onTurnStart?: (card: Card | null) => void;
  onCardChange?: (
    card: Card | null,
    mode: 'instant' | 'advance' | 'undo',
    undoFromDir?: Exclude<SwipeDir, null>,
  ) => void;
  onStatsChange?: () => void;
  onTimerTick?: (timeLeft: number, duration: number, remainingMs: number) => void;
  onTimerStateChange?: (state: TimerRunState, remainingMs: number, durationMs: number) => void;
  onPauseChange?: (isPaused: boolean, reason: PauseReason) => void;
  onTurnEnd?: () => void;
}

let callbacks: TurnCallbacks = {};

export function setTurnCallbacks(nextCallbacks: TurnCallbacks): void {
  callbacks = nextCallbacks;
}

export function actionToSwipeDir(action: ActionType): Exclude<SwipeDir, null> {
  if (action === 'correct') return 'correct';
  if (action === 'tabu') return 'forbidden';
  return 'pass';
}

export function swipeDirToAction(dir: Exclude<SwipeDir, null>): ActionType {
  if (dir === 'correct') return 'correct';
  if (dir === 'forbidden') return 'tabu';
  return 'pass';
}

export function canPassCurrentTurn(): boolean {
  return gameState.passLimit === Infinity || gameState.turnPassesLeft > 0;
}

export function canInteractWithTurn(): boolean {
  if (gameState.currentScreen !== 'play') return false;
  if (gameState.isAnimating) return false;
  if (gameState.isPaused && gameState.pauseReason === 'manual') return false;
  return true;
}

/**
 * Returns the active/upcoming describer for the given team (defaults to currentTeamIndex).
 * During active play & turn summary, returns the locked `turnDescriberIdx` player;
 * during ready/countdown, previews the next eligible describer starting at `nextDescriberIdx`.
 * Returns `null` if the team has 0 players.
 */
export function getCurrentDescriber(teamIndex = gameState.currentTeamIndex): Player | null {
  const team = gameState.teams[teamIndex];
  if (!team || team.players.length === 0) return null;

  if (teamIndex === gameState.currentTeamIndex && gameState.turnDescriberIdx !== null) {
    return team.players[gameState.turnDescriberIdx % team.players.length] ?? null;
  }

  const eligibleIdx = findNextEligibleDescriberIdx(team, team.nextDescriberIdx);
  return team.players[eligibleIdx] ?? null;
}

/**
 * Selects an eligible upcoming describer before a turn begins (`turnDescriberIdx === null`).
 * Returns `true` if updated, `false` if mid-turn or `playerIdx` is invalid/ineligible.
 */
export function selectUpcomingDescriber(
  playerIdx: number,
  teamIndex = gameState.currentTeamIndex,
): boolean {
  if (gameState.turnDescriberIdx !== null) return false;
  const team = gameState.teams[teamIndex];
  if (!team || team.players.length === 0) return false;
  if (!Number.isInteger(playerIdx) || playerIdx < 0 || playerIdx >= team.players.length) {
    return false;
  }
  if (!getEligibleDescriberIndices(team).includes(playerIdx)) {
    return false;
  }
  team.nextDescriberIdx = playerIdx;
  return true;
}

export function resetActiveTurnState(): void {
  stopTurnTimer(callbacks.onTimerStateChange);
  stopCountdown();

  gameState.isAnimating = false;
  gameState.isPaused = false;
  gameState.pauseReason = 'none';
  gameState.turnDescriberIdx = null;
  gameState.turnStats = { correct: 0, tabu: 0 };
  gameState.turnHistory = [];
  gameState.lastAction = null;
  gameState.lastTickedSecond = null;
  gameState.turnEndTime = 0;
  gameState.remainingMs =
    gameState.turnDuration === Infinity ? Infinity : gameState.turnDuration * 1000;

  callbacks.onPauseChange?.(false, 'none');
}

function runActiveTimer(): void {
  startTurnTimer({
    onTick: (timeLeft, duration, remainingMs) => {
      callbacks.onTimerTick?.(timeLeft, duration, remainingMs);
    },
    onStateChange: (state, remainingMs, durationMs) => {
      callbacks.onTimerStateChange?.(state, remainingMs, durationMs);
    },
    onTimeUp: () => {
      endTurn(false);
    },
  });
}

export function startTurn(): Card | null {
  resetActiveTurnState();

  gameState.turnPassesLeft = gameState.passLimit;
  gameState.timeLeft = gameState.turnDuration;
  gameState.remainingMs =
    gameState.turnDuration === Infinity ? Infinity : gameState.turnDuration * 1000;
  gameState.lastTickedSecond = gameState.timeLeft;

  const activeTeam = gameState.teams[gameState.currentTeamIndex];
  if (activeTeam && activeTeam.players.length > 0) {
    const eligibleIdx = findNextEligibleDescriberIdx(activeTeam, activeTeam.nextDescriberIdx);
    activeTeam.nextDescriberIdx = eligibleIdx;
    gameState.turnDescriberIdx = eligibleIdx;
  } else {
    gameState.turnDescriberIdx = null;
  }

  const firstCard = drawNextCard();

  callbacks.onStatsChange?.();
  callbacks.onTimerTick?.(gameState.timeLeft, gameState.turnDuration, gameState.remainingMs);
  callbacks.onTurnStart?.(firstCard);

  void requestWakeLock();
  runActiveTimer();

  return firstCard;
}

export function pauseManually(): void {
  if (gameState.currentScreen !== 'play') return;
  gameState.isPaused = true;
  gameState.pauseReason = 'manual';
  pauseTurnTimer(callbacks.onTimerStateChange);
  void releaseWakeLock();
  void haptics.trigger('pass');
  callbacks.onPauseChange?.(true, 'manual');
}

export function resumeGame(): void {
  if (gameState.currentScreen !== 'play') return;
  gameState.isPaused = false;
  gameState.pauseReason = 'none';
  void haptics.trigger('pass');
  callbacks.onPauseChange?.(false, 'none');
  void requestWakeLock();
  runActiveTimer();
}

export function resumeIfPausedByUndo(): void {
  if (gameState.isPaused && gameState.pauseReason === 'undo') {
    gameState.isPaused = false;
    gameState.pauseReason = 'none';
    callbacks.onPauseChange?.(false, 'none');
    void requestWakeLock();
    runActiveTimer();
  }
}

export function commitAction(
  type: ActionType,
  swipeDir?: Exclude<SwipeDir, null>,
): Card | null {
  if (gameState.isPaused && gameState.pauseReason === 'manual') return null;

  if (type === 'pass' && !canPassCurrentTurn()) {
    soundManager.playNoPass();
    void haptics.trigger('nopass');
    return null;
  }

  const played = gameState.currentCard;
  if (!played) return null;

  resumeIfPausedByUndo();

  if (type === 'correct') {
    soundManager.playCorrect();
    void haptics.trigger('correct');
    gameState.turnStats.correct++;
  } else if (type === 'tabu') {
    soundManager.playTabu();
    void haptics.trigger('tabu');
    gameState.turnStats.tabu++;
  } else {
    soundManager.playPass();
    void haptics.trigger('pass');
    if (gameState.passLimit !== Infinity && gameState.turnPassesLeft !== Infinity) {
      gameState.turnPassesLeft = Math.max(0, gameState.turnPassesLeft - 1);
    }
  }

  markCardAsPlayed(played);

  const dir = swipeDir ?? actionToSwipeDir(type);
  gameState.lastAction = { type, card: played, swipeDir: dir };
  gameState.turnHistory.push({ card: played, type });

  const nextCard = drawNextCard();

  callbacks.onStatsChange?.();
  callbacks.onCardChange?.(nextCard, 'advance');

  return nextCard;
}

export function undoLastAction(): Card | null {
  if (!gameState.lastAction) return null;
  if (gameState.isPaused && gameState.pauseReason === 'manual') return null;

  soundManager.playUndo();
  void haptics.trigger('undo');

  const last = gameState.lastAction;

  if (last.type === 'correct') {
    gameState.turnStats.correct = Math.max(0, gameState.turnStats.correct - 1);
  } else if (last.type === 'tabu') {
    gameState.turnStats.tabu = Math.max(0, gameState.turnStats.tabu - 1);
  } else if (last.type === 'pass') {
    if (gameState.passLimit !== Infinity && gameState.turnPassesLeft !== Infinity) {
      gameState.turnPassesLeft++;
    }
  }

  if (gameState.turnHistory.length > 0) {
    gameState.turnHistory.pop();
  }

  const previousCard = last.card;
  unmarkCardAsPlayed(previousCard);

  // Return the currently displayed unplayed card back into the deck
  if (gameState.currentCard && gameState.currentCard.id !== previousCard.id) {
    returnCardToDeck(gameState.currentCard);
  }

  gameState.currentCard = previousCard;
  gameState.lastAction = null;

  // Pause the timer on Undo without hiding the card, preserving exact remainingMs
  gameState.isPaused = true;
  gameState.pauseReason = 'undo';
  pauseTurnTimer(callbacks.onTimerStateChange);

  const undoDir = last.swipeDir ?? actionToSwipeDir(last.type);
  callbacks.onPauseChange?.(true, 'undo');
  callbacks.onStatsChange?.();
  callbacks.onCardChange?.(previousCard, 'undo', undoDir);

  return previousCard;
}

export function endTurn(playCue = false): void {
  if (playCue) {
    soundManager.playTimeUp();
    void haptics.trigger('timeup');
  }

  stopTurnTimer(callbacks.onTimerStateChange);
  gameState.isAnimating = false;
  gameState.isPaused = false;
  gameState.pauseReason = 'none';
  void releaseWakeLock();

  // Baseline team score before interactive turn review adjustments
  gameState.turnInitialTeamScore = gameState.teams[gameState.currentTeamIndex]?.score ?? 0;
  recalculateActiveTeamScore();

  callbacks.onPauseChange?.(false, 'none');
  callbacks.onTurnEnd?.();
}
