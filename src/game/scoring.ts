import type { ActionType, Player, Team, TurnHistoryItem } from '../types';
import { gameState } from '../state/gameState';

export interface TurnScoreBreakdown {
  correctCount: number;
  tabuCount: number;
  passCount: number;
  netScore: number;
}

export interface RankedTeam {
  team: Team;
  teamIndex: number;
  rank: number;
  isWinner: boolean;
}

export interface BestDescriberResult {
  player: Player;
  teamIndex: number;
  teamName: string;
  netScore: number;
}

export interface MatchTurnSummary {
  totalTurns: number;
  minPerPlayer: number;
  maxPerPlayer: number;
  hasPlayers: boolean;
}

/**
 * Pure calculation of total turns in a match and the per-player describing
 * count (or min–max range) across the active teams that have players configured.
 */
export function computeMatchTurnSummary(
  teamCount: number,
  playerCounts: readonly number[],
  totalRounds: number,
): MatchTurnSummary {
  const safeTeamCount = Math.max(0, Math.floor(teamCount));
  const safeRounds = totalRounds === Infinity ? Infinity : Math.max(0, Math.floor(totalRounds));
  const totalTurns = safeRounds === Infinity ? Infinity : safeTeamCount * safeRounds;

  const activeCounts: number[] = [];
  for (let i = 0; i < safeTeamCount && i < playerCounts.length; i++) {
    const count = Math.floor(playerCounts[i] ?? 0);
    if (count > 0) activeCounts.push(count);
  }

  if (activeCounts.length === 0) {
    return { totalTurns, minPerPlayer: 0, maxPerPlayer: 0, hasPlayers: false };
  }

  if (safeRounds === Infinity) {
    return {
      totalTurns: Infinity,
      minPerPlayer: Infinity,
      maxPerPlayer: Infinity,
      hasPlayers: true,
    };
  }

  let minPerPlayer = Infinity;
  let maxPerPlayer = 0;
  for (const p of activeCounts) {
    const teamMin = Math.floor(safeRounds / p);
    const teamMax = Math.ceil(safeRounds / p);
    if (teamMin < minPerPlayer) minPerPlayer = teamMin;
    if (teamMax > maxPerPlayer) maxPerPlayer = teamMax;
  }

  return {
    totalTurns,
    minPerPlayer: minPerPlayer === Infinity ? 0 : minPerPlayer,
    maxPerPlayer,
    hasPlayers: true,
  };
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
 * Pure competition-ranking of N teams (2..4) sorted descending by score.
 * Tied scores share the same 1-based rank; `isDraw` is true when multiple teams
 * share the top score.
 */
export function rankTeams(
  teams: readonly Team[],
): { ranked: RankedTeam[]; isDraw: boolean; winnerIndices: number[] } {
  if (teams.length === 0) {
    return { ranked: [], isDraw: false, winnerIndices: [] };
  }

  const indexed = teams.map((team, teamIndex) => ({ team, teamIndex }));
  indexed.sort((a, b) => b.team.score - a.team.score || a.teamIndex - b.teamIndex);

  const topScore = indexed[0].team.score;
  const winnerIndices: number[] = [];
  const ranked: RankedTeam[] = [];

  for (let i = 0; i < indexed.length; i++) {
    const { team, teamIndex } = indexed[i];
    const rank =
      i > 0 && team.score === indexed[i - 1].team.score ? ranked[i - 1].rank : i + 1;
    const isWinner = team.score === topScore;
    if (isWinner) winnerIndices.push(teamIndex);
    ranked.push({ team, teamIndex, rank, isWinner });
  }

  return {
    ranked,
    isDraw: winnerIndices.length > 1,
    winnerIndices,
  };
}

/**
 * Legacy helper preserved for 2-team callers; delegates to `rankTeams`.
 */
export function determineWinner(
  teams: readonly Team[],
): { winnerIndex: number | null; isDraw: boolean } {
  const { isDraw, winnerIndices } = rankTeams(teams);
  if (winnerIndices.length === 0 || isDraw) {
    return { winnerIndex: null, isDraw };
  }
  return { winnerIndex: winnerIndices[0], isDraw: false };
}

/**
 * Pure accumulator applying a finalized turn's history to a player's stats.
 * Called only when advancing past Summary so draft review edits are included.
 */
export function applyTurnToPlayerStats(
  player: Player,
  history: readonly TurnHistoryItem[],
): void {
  const { correctCount, tabuCount, passCount } = calculateTurnBreakdown(history, 0);
  player.stats.correct += correctCount;
  player.stats.tabu += tabuCount;
  player.stats.pass += passCount;
  player.stats.turns += 1;
}

/**
 * Finds the highest-performing describer across all teams (highest net score,
 * tiebreaker highest correct, then fewest tabu). Skips teams with 0 players
 * and players who have taken 0 turns; returns `null` if no player took a turn.
 */
export function bestDescriber(
  teams: readonly Team[],
  tabuPenalty: number,
): BestDescriberResult | null {
  const safePenalty = Math.max(0, tabuPenalty);
  let best: BestDescriberResult | null = null;

  for (let teamIndex = 0; teamIndex < teams.length; teamIndex++) {
    const team = teams[teamIndex];
    for (const player of team.players) {
      if (player.stats.turns <= 0) continue;
      const netScore = player.stats.correct - player.stats.tabu * safePenalty;

      if (
        best === null ||
        netScore > best.netScore ||
        (netScore === best.netScore && player.stats.correct > best.player.stats.correct) ||
        (netScore === best.netScore &&
          player.stats.correct === best.player.stats.correct &&
          player.stats.tabu < best.player.stats.tabu)
      ) {
        best = {
          player,
          teamIndex,
          teamName: team.name,
          netScore,
        };
      }
    }
  }

  return best;
}

/**
 * Recomputes the active team's score from `turnInitialTeamScore` and the
 * (possibly user-adjusted) `turnHistory`. Returns the turn's net score.
 */
export function recalculateActiveTeamScore(): number {
  const netScore = calculateTurnNet(gameState.turnHistory, gameState.tabuPenalty);
  const activeTeam = gameState.teams[gameState.currentTeamIndex];
  if (activeTeam) {
    activeTeam.score = gameState.turnInitialTeamScore + netScore;
  }
  return netScore;
}

/**
 * Returns the 0-based indices of all players on `team` who have taken the
 * fewest turns so far (`player.stats.turns === minTurns`), ensuring nobody
 * describes twice in a cycle before every teammate has described once.
 */
export function getEligibleDescriberIndices(team: Team): number[] {
  if (team.players.length === 0) return [];

  let minTurns = Infinity;
  for (const player of team.players) {
    if (player.stats.turns < minTurns) {
      minTurns = player.stats.turns;
    }
  }

  const eligible: number[] = [];
  for (let i = 0; i < team.players.length; i++) {
    if (team.players[i].stats.turns === minTurns) {
      eligible.push(i);
    }
  }
  return eligible;
}

/**
 * Starting at `startFromIdx` (wrapped modulo `team.players.length`), scans
 * circularly for the first player whose `stats.turns === minTurns`.
 */
export function findNextEligibleDescriberIdx(team: Team, startFromIdx: number): number {
  const len = team.players.length;
  if (len === 0) return 0;

  let minTurns = Infinity;
  for (const player of team.players) {
    if (player.stats.turns < minTurns) {
      minTurns = player.stats.turns;
    }
  }

  const safeStart = Number.isFinite(startFromIdx) ? Math.floor(startFromIdx) : 0;
  const normalizedStart = ((safeStart % len) + len) % len;

  for (let offset = 0; offset < len; offset++) {
    const idx = (normalizedStart + offset) % len;
    if (team.players[idx].stats.turns === minTurns) {
      return idx;
    }
  }
  return 0;
}

/**
 * Finalizes active describer stats, rotates the active team's describer cursor,
 * advances turn ownership across N teams (incrementing `currentRound` on wrap),
 * and indicates whether the game moves to `'ready'` or `'gameover'`.
 */
export function advanceToNextTurn(): 'ready' | 'gameover' {
  const activeTeam = gameState.teams[gameState.currentTeamIndex];
  if (activeTeam && gameState.turnDescriberIdx !== null && activeTeam.players.length > 0) {
    const describer = activeTeam.players[gameState.turnDescriberIdx % activeTeam.players.length];
    if (describer) {
      applyTurnToPlayerStats(describer, gameState.turnHistory);
    }
    activeTeam.nextDescriberIdx = findNextEligibleDescriberIdx(
      activeTeam,
      activeTeam.nextDescriberIdx + 1,
    );
  }
  gameState.turnDescriberIdx = null;

  const teamCount = Math.max(1, gameState.teams.length);
  gameState.currentTeamIndex = (gameState.currentTeamIndex + 1) % teamCount;
  if (gameState.currentTeamIndex === 0) {
    gameState.currentRound++;
  }

  if (gameState.totalRounds !== Infinity && gameState.currentRound > gameState.totalRounds) {
    return 'gameover';
  }
  return 'ready';
}
