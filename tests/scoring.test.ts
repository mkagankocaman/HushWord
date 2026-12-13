import { beforeEach, describe, expect, it } from 'vitest';
import type { Card, TurnHistoryItem } from '../src/types';
import {
  advanceToNextTurn,
  applyTurnResult,
  calculateTurnBreakdown,
  calculateTurnNet,
  determineWinner,
  recalculateActiveTeamScore,
} from '../src/game/scoring';
import { gameState } from '../src/state/gameState';

const makeCard = (id: number): Card => ({
  id,
  word: `WORD_${id}`,
  forbidden: ['F1', 'F2', 'F3', 'F4', 'F5'],
});

describe('scoring', () => {
  beforeEach(() => {
    gameState.teams = [
      { name: 'Team 1', score: 0 },
      { name: 'Team 2', score: 0 },
    ];
    gameState.currentTeamIndex = 0;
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

    // User flips card #2 from correct -> tabu during review
    gameState.turnHistory[1].type = 'tabu';
    expect(recalculateActiveTeamScore()).toBe(-1);
    expect(gameState.teams[0].score).toBe(3);

    // User flips card #2 from tabu -> pass during review
    gameState.turnHistory[1].type = 'pass';
    expect(recalculateActiveTeamScore()).toBe(1);
    expect(gameState.teams[0].score).toBe(5);
  });

  it('determines winner or draw accurately', () => {
    expect(
      determineWinner([
        { name: 'Team 1', score: 10 },
        { name: 'Team 2', score: 7 },
      ]),
    ).toEqual({ winnerIndex: 0, isDraw: false });

    expect(
      determineWinner([
        { name: 'Team 1', score: -2 },
        { name: 'Team 2', score: 0 },
      ]),
    ).toEqual({ winnerIndex: 1, isDraw: false });

    expect(
      determineWinner([
        { name: 'Team 1', score: 5 },
        { name: 'Team 2', score: 5 },
      ]),
    ).toEqual({ winnerIndex: null, isDraw: true });
  });

  it('advances teams and rounds properly and detects game over', () => {
    gameState.totalRounds = 2;
    gameState.currentRound = 1;
    gameState.currentTeamIndex = 0;

    expect(advanceToNextTurn()).toBe('ready');
    expect(gameState.currentTeamIndex).toBe(1);
    expect(gameState.currentRound).toBe(1);

    expect(advanceToNextTurn()).toBe('ready');
    expect(gameState.currentTeamIndex).toBe(0);
    expect(gameState.currentRound).toBe(2);

    expect(advanceToNextTurn()).toBe('ready');
    expect(gameState.currentTeamIndex).toBe(1);
    expect(gameState.currentRound).toBe(2);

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
});
