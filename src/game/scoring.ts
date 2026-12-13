import type { ActionType, Team, TurnHistoryItem } from '../types';
import { gameState } from '../state/gameState';

export interface TurnScoreBreakdown {
  correctCount: number;
  tabuCount: number;
  passCount: number;
  netScore: number;
}

/**
 * Pure calculation of turn statistics and net score delta.
 */
export function calculateTurnBreakdown(
  history: readonly TurnHistoryItem[],
  tabuPenalty: number,
): TurnScoreBreakdown {
  let correctCount = 0;
  let tabuCount = 0;
  let passCount = 0;

  for (const item of history) {
    if (item.type === 'correct') correctCount++;
    else if (item.type === 'tabu') tabuCount++;
    else passCount++;
  }

  const safePenalty = Math.max(0, tabuPenalty);
  const netScore = correctCount - tabuCount * safePenalty;

  return { correctCount, tabuCount, passCount, netScore };
}

/**
 * Pure check for whether any draft word classification differs from the
 * committed turn history.
 */
export function hasDraftChanges(
  history: readonly TurnHistoryItem[],
  draftTypes: readonly ActionType[],
): boolean {
  const len = Math.min(history.length, draftTypes.length);
  for (let i = 0; i < len; i++) {
    if (history[i].type !== draftTypes[i]) return true;
  }
  return false;
}

/**
 * Pure breakdown calculation using a draft ActionType array without
 * mutating the committed TurnHistoryItem list.
 */
export function calculateDraftBreakdown(
  history: readonly TurnHistoryItem[],
  draftTypes: readonly ActionType[],
  tabuPenalty: number,
): TurnScoreBreakdown {
  let correctCount = 0;
  let tabuCount = 0;
  let passCount = 0;

  const len = history.length;
  for (let i = 0; i < len; i++) {
    const type = draftTypes[i] ?? history[i].type;
    if (type === 'correct') correctCount++;
    else if (type === 'tabu') tabuCount++;
    else passCount++;
  }

  const safePenalty = Math.max(0, tabuPenalty);
  const netScore = correctCount - tabuCount * safePenalty;

  return { correctCount, tabuCount, passCount, netScore };
}

/**
 * Commits an approved draft ActionType array back into the live turn history.
 * Should only be called when the user explicitly confirms Save.
 */
export function commitDraftHistoryTypes(
  history: TurnHistoryItem[],
  draftTypes: readonly ActionType[],
): void {
  const len = Math.min(history.length, draftTypes.length);
  for (let i = 0; i < len; i++) {
    history[i].type = draftTypes[i];
  }
}

/**
 * Pure net score calculation for a single turn's history.
 */
export function calculateTurnNet(
  history: readonly TurnHistoryItem[],
  tabuPenalty: number,
): number {
  return calculateTurnBreakdown(history, tabuPenalty).netScore;
}

/**
 * Pure calculation returning the team's updated total score from its
 * baseline pre-turn score plus the turn's net points.
 */
export function applyTurnResult(
  initialScore: number,
  history: readonly TurnHistoryItem[],
  tabuPenalty: number,
): number {
  return initialScore + calculateTurnNet(history, tabuPenalty);
}

/**
 * Pure winner determination for the two teams.
 */
export function determineWinner(
  teams: readonly [Team, Team],
): { winnerIndex: 0 | 1 | null; isDraw: boolean } {
  const [team1, team2] = teams;
  if (team1.score > team2.score) return { winnerIndex: 0, isDraw: false };
  if (team2.score > team1.score) return { winnerIndex: 1, isDraw: false };
  return { winnerIndex: null, isDraw: true };
}

/**
 * Recomputes the active team's score from `turnInitialTeamScore` and the
 * (possibly user-adjusted) `turnHistory`. Returns the turn's net score.
 */
export function recalculateActiveTeamScore(): number {
  const netScore = calculateTurnNet(gameState.turnHistory, gameState.tabuPenalty);
  gameState.teams[gameState.currentTeamIndex].score = gameState.turnInitialTeamScore + netScore;
  return netScore;
}

/**
 * Advances turn ownership to the next team/round and indicates whether
 * the game should move to 'ready' or 'gameover'.
 */
export function advanceToNextTurn(): 'ready' | 'gameover' {
  if (gameState.currentTeamIndex === 0) {
    gameState.currentTeamIndex = 1;
  } else {
    gameState.currentTeamIndex = 0;
    gameState.currentRound++;
  }

  if (gameState.totalRounds !== Infinity && gameState.currentRound > gameState.totalRounds) {
    return 'gameover';
  }
  return 'ready';
}
