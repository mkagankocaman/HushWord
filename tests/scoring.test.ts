import { beforeEach, describe, expect, it } from 'vitest';
import type { ActionType, Card, TurnHistoryItem } from '../src/types';
import {
  advanceToNextTurn,
  applyTurnResult,
  applyTurnToPlayerStats,
  bestDescriber,
  calculateDraftBreakdown,
  calculateTurnBreakdown,
  calculateTurnNet,
  commitDraftHistoryTypes,
  computeMatchTurnSummary,
  determineWinner,
  hasDraftChanges,
  rankTeams,
  recalculateActiveTeamScore,
} from '../src/game/scoring';
import { createTeam, gameState } from '../src/state/gameState';

const makeCard = (id: number): Card => ({
  id,
  word: `WORD_${id}`,
  forbidden: ['F1', 'F2', 'F3', 'F4', 'F5'],
});

describe('scoring', () => {
  beforeEach(() => {
    gameState.teams = [createTeam('Team 1'), createTeam('Team 2')];
    gameState.currentTeamIndex = 0;
    gameState.turnDescriberIdx = null;
    gameState.currentRound = 1;
    gameState.totalRounds = 3;
    gameState.tabuPenalty = 1;
    gameState.turnInitialTeamScore = 0;
    gameState.turnHistory = [];
  });

  it('calculates turn breakdown and net score accurately', () => {
    const history: TurnHistoryItem[] = [
      { card: makeCard(1), type: 'correct' },
      { card: makeCard(2), type: 'correct' },
      { card: makeCard(3), type: 'tabu' },
      { card: makeCard(4), type: 'pass' },
      { card: makeCard(5), type: 'correct' },
    ];

    expect(calculateTurnBreakdown(history, 1)).toEqual({
      correctCount: 3,
      tabuCount: 1,
      passCount: 1,
      netScore: 2,
    });
    expect(calculateTurnNet(history, 2)).toBe(1);
    expect(calculateTurnNet(history, 0)).toBe(3);
  });

  it('supports negative net scores and empty turns', () => {
    expect(calculateTurnNet([], 2)).toBe(0);
    const allTabu: TurnHistoryItem[] = [
      { card: makeCard(1), type: 'tabu' },
      { card: makeCard(2), type: 'tabu' },
    ];
    expect(calculateTurnNet(allTabu, 2)).toBe(-4);
    expect(applyTurnResult(5, allTabu, 2)).toBe(1);
    expect(applyTurnResult(2, allTabu, 2)).toBe(-2);
  });

  it('recalculates active team score cleanly during interactive round review edits', () => {
    gameState.teams[0].score = 4;
    gameState.turnInitialTeamScore = 4;
    gameState.tabuPenalty = 2;
    gameState.turnHistory = [
      { card: makeCard(1), type: 'correct' },
      { card: makeCard(2), type: 'correct' },
    ];

    expect(recalculateActiveTeamScore()).toBe(2);
    expect(gameState.teams[0].score).toBe(6);

    gameState.turnHistory[1].type = 'tabu';
    expect(recalculateActiveTeamScore()).toBe(-1);
    expect(gameState.teams[0].score).toBe(3);

    gameState.turnHistory[1].type = 'pass';
    expect(recalculateActiveTeamScore()).toBe(1);
    expect(gameState.teams[0].score).toBe(5);
  });

  it('ranks 2 to 4 teams accurately including ties and multi-way draws', () => {
    const t1 = { ...createTeam('Alpha'), score: 12 };
    const t2 = { ...createTeam('Beta'), score: 9 };
    const t3 = { ...createTeam('Gamma'), score: 12 };
    const t4 = { ...createTeam('Delta'), score: 4 };

    const tieResult = rankTeams([t1, t2, t3, t4]);
    expect(tieResult.isDraw).toBe(true);
    expect(tieResult.winnerIndices).toEqual([0, 2]);
    expect(tieResult.ranked.map((r) => [r.team.name, r.rank, r.isWinner])).toEqual([
      ['Alpha', 1, true],
      ['Gamma', 1, true],
      ['Beta', 3, false],
      ['Delta', 4, false],
    ]);

    const clearWin = rankTeams([
      { ...createTeam('T1'), score: 5 },
      { ...createTeam('T2'), score: 11 },
      { ...createTeam('T3'), score: 5 },
    ]);
    expect(clearWin.isDraw).toBe(false);
    expect(clearWin.winnerIndices).toEqual([1]);
    expect(clearWin.ranked.map((r) => [r.team.name, r.rank, r.isWinner])).toEqual([
      ['T2', 1, true],
      ['T1', 2, false],
      ['T3', 2, false],
    ]);

    expect(
      determineWinner([
        { ...createTeam('Team 1'), score: 10 },
        { ...createTeam('Team 2'), score: 7 },
      ]),
    ).toEqual({ winnerIndex: 0, isDraw: false });
  });

  it('accumulates player stats and picks Best Describer with tiebreakers', () => {
    const teamA = createTeam('A', ['Ayşe', 'Ali']);
    const teamB = createTeam('B', ['Can']);
    const teamC = createTeam('C'); // 0 players

    // No turns taken yet -> null
    expect(bestDescriber([teamA, teamB, teamC], 1)).toBeNull();

    // Ayşe: 4 correct, 1 tabu, 1 pass -> net 3
    applyTurnToPlayerStats(teamA.players[0], [
      { card: makeCard(1), type: 'correct' },
      { card: makeCard(2), type: 'correct' },
      { card: makeCard(3), type: 'correct' },
      { card: makeCard(4), type: 'correct' },
      { card: makeCard(5), type: 'tabu' },
      { card: makeCard(6), type: 'pass' },
    ]);
    expect(teamA.players[0].stats).toEqual({ correct: 4, tabu: 1, pass: 1, turns: 1 });

    // Can: 3 correct, 0 tabu -> net 3 (tied on net, fewer correct -> Ayşe wins)
    applyTurnToPlayerStats(teamB.players[0], [
      { card: makeCard(7), type: 'correct' },
      { card: makeCard(8), type: 'correct' },
      { card: makeCard(9), type: 'correct' },
    ]);
    const winner1 = bestDescriber([teamA, teamB, teamC], 1);
    expect(winner1?.player.name).toBe('Ayşe');
    expect(winner1?.netScore).toBe(3);

    // Ali: 4 correct, 0 tabu (penalty 0 -> both net 4, both 4 correct, Ali has fewer tabu -> Ali wins)
    applyTurnToPlayerStats(teamA.players[1], [
      { card: makeCard(10), type: 'correct' },
      { card: makeCard(11), type: 'correct' },
      { card: makeCard(12), type: 'correct' },
      { card: makeCard(13), type: 'correct' },
    ]);
    const winnerPenalty0 = bestDescriber([teamA, teamB, teamC], 0);
    expect(winnerPenalty0?.player.name).toBe('Ali');
    expect(winnerPenalty0?.netScore).toBe(4);
  });

  it('rotates N teams, commits describer stats, cycles nextDescriberIdx, and detects game over', () => {
    gameState.teams = [
      createTeam('T1', ['P1', 'P2']),
      createTeam('T2', ['Q1']),
      createTeam('T3'),
    ];
    gameState.totalRounds = 2;
    gameState.currentRound = 1;
    gameState.currentTeamIndex = 0;

    // Round 1, Team 0 (P1 describes)
    gameState.turnDescriberIdx = 0;
    gameState.turnHistory = [{ card: makeCard(1), type: 'correct' }];
    expect(advanceToNextTurn()).toBe('ready');
    expect(gameState.teams[0].players[0].stats).toEqual({ correct: 1, tabu: 0, pass: 0, turns: 1 });
    expect(gameState.teams[0].nextDescriberIdx).toBe(1);
    expect(gameState.turnDescriberIdx).toBeNull();
    expect(gameState.currentTeamIndex).toBe(1);
    expect(gameState.currentRound).toBe(1);

    // Round 1, Team 1 (Q1 describes)
    gameState.turnDescriberIdx = 0;
    gameState.turnHistory = [{ card: makeCard(2), type: 'tabu' }];
    expect(advanceToNextTurn()).toBe('ready');
    expect(gameState.teams[1].players[0].stats).toEqual({ correct: 0, tabu: 1, pass: 0, turns: 1 });
    expect(gameState.teams[1].nextDescriberIdx).toBe(0);
    expect(gameState.currentTeamIndex).toBe(2);
    expect(gameState.currentRound).toBe(1);

    // Round 1, Team 2 (0 players) -> wraps to Round 2, Team 0
    gameState.turnDescriberIdx = null;
    gameState.turnHistory = [];
    expect(advanceToNextTurn()).toBe('ready');
    expect(gameState.currentTeamIndex).toBe(0);
    expect(gameState.currentRound).toBe(2);

    // Round 2, Team 0 (P2 describes) -> wraps nextDescriberIdx back to 0
    gameState.turnDescriberIdx = 1;
    gameState.turnHistory = [
      { card: makeCard(3), type: 'correct' },
      { card: makeCard(4), type: 'correct' },
    ];
    expect(advanceToNextTurn()).toBe('ready');
    expect(gameState.teams[0].players[1].stats).toEqual({ correct: 2, tabu: 0, pass: 0, turns: 1 });
    expect(gameState.teams[0].nextDescriberIdx).toBe(0);

    // Round 2, Team 1 & Team 2 -> gameover
    expect(advanceToNextTurn()).toBe('ready');
    expect(advanceToNextTurn()).toBe('gameover');
    expect(gameState.currentRound).toBe(3);
  });

  it('never ends automatically in infinite rounds mode', () => {
    gameState.totalRounds = Infinity;
    gameState.currentRound = 99;
    gameState.currentTeamIndex = 1;

    expect(advanceToNextTurn()).toBe('ready');
    expect(gameState.currentRound).toBe(100);
    expect(gameState.currentTeamIndex).toBe(0);
  });

  it('tracks draft review changes without mutating committed history or team score until saved', () => {
    gameState.teams[0].score = 5;
    gameState.turnInitialTeamScore = 3;
    gameState.tabuPenalty = 2;
    gameState.turnHistory = [
      { card: makeCard(1), type: 'correct' },
      { card: makeCard(2), type: 'correct' },
      { card: makeCard(3), type: 'pass' },
    ];

    const draft: ActionType[] = gameState.turnHistory.map((item) => item.type);
    expect(hasDraftChanges(gameState.turnHistory, draft)).toBe(false);
    expect(calculateDraftBreakdown(gameState.turnHistory, draft, 2)).toEqual({
      correctCount: 2,
      tabuCount: 0,
      passCount: 1,
      netScore: 2,
    });

    draft[1] = 'tabu';
    draft[2] = 'correct';

    expect(hasDraftChanges(gameState.turnHistory, draft)).toBe(true);
    expect(calculateDraftBreakdown(gameState.turnHistory, draft, 2)).toEqual({
      correctCount: 2,
      tabuCount: 1,
      passCount: 0,
      netScore: 0,
    });

    expect(gameState.turnHistory.map((i) => i.type)).toEqual(['correct', 'correct', 'pass']);
    expect(gameState.teams[0].score).toBe(5);

    draft[1] = 'correct';
    draft[2] = 'pass';
    expect(hasDraftChanges(gameState.turnHistory, draft)).toBe(false);

    draft[0] = 'tabu';
    expect(hasDraftChanges(gameState.turnHistory, draft)).toBe(true);
    commitDraftHistoryTypes(gameState.turnHistory, draft);
    expect(gameState.turnHistory.map((i) => i.type)).toEqual(['tabu', 'correct', 'pass']);
    expect(recalculateActiveTeamScore()).toBe(-1);
    expect(gameState.teams[0].score).toBe(2);
  });

  it('computes match turn summary and per-player describing ranges accurately', () => {
    // 0 players configured
    expect(computeMatchTurnSummary(2, [0, 0], 3)).toEqual({
      totalTurns: 6,
      minPerPlayer: 0,
      maxPerPlayer: 0,
      hasPlayers: false,
    });

    // Equal players dividing rounds evenly (2 teams x 3 players x 3 rounds -> 6 turns, 1 each)
    expect(computeMatchTurnSummary(2, [3, 3], 3)).toEqual({
      totalTurns: 6,
      minPerPlayer: 1,
      maxPerPlayer: 1,
      hasPlayers: true,
    });

    // Uneven rounds per player (2 teams x 2 players x 3 rounds -> 6 turns, 1..2 each)
    expect(computeMatchTurnSummary(2, [2, 2], 3)).toEqual({
      totalTurns: 6,
      minPerPlayer: 1,
      maxPerPlayer: 2,
      hasPlayers: true,
    });

    // More players than rounds (4 players, 3 rounds -> 0..1 each), ignoring inactive team slots
    expect(computeMatchTurnSummary(2, [4, 0, 10, 10], 3)).toEqual({
      totalTurns: 6,
      minPerPlayer: 0,
      maxPerPlayer: 1,
      hasPlayers: true,
    });

    // Mixed team roster sizes across 3 teams (3 teams x [2, 3, 4] players x 4 rounds -> 12 turns, 1..2 each)
    expect(computeMatchTurnSummary(3, [2, 3, 4], 4)).toEqual({
      totalTurns: 12,
      minPerPlayer: 1,
      maxPerPlayer: 2,
      hasPlayers: true,
    });

    // Infinite rounds
    expect(computeMatchTurnSummary(2, [3, 3], Infinity)).toEqual({
      totalTurns: Infinity,
      minPerPlayer: Infinity,
      maxPerPlayer: Infinity,
      hasPlayers: true,
    });
  });
});
