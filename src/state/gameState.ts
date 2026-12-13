import type { GameState } from '../types';

export const gameState: GameState = {
  currentLanguage: 'en',
  currentScreen: 'setup',
  teams: [
    { name: 'Team 1', score: 0 },
    { name: 'Team 2', score: 0 },
  ],
  currentTeamIndex: 0,
  turnDuration: 60,
  totalRounds: 3,
  tabuPenalty: 1,
  passLimit: 3,
  currentRound: 1,

  // Deck management
  rawCards: [],
  availableCards: [],
  playedCardIds: new Set<number>(),
  currentCard: null,

  // Active turn state
  turnPassesLeft: 3,
  turnStats: { correct: 0, tabu: 0 },
  turnHistory: [],
  lastAction: null,
  timeLeft: 60,
  lastTickedSecond: null,
  turnEndTime: 0,
  turnInitialTeamScore: 0,

  // Pause state
  pauseReason: 'none',
  isPaused: false,

  // Animation / interaction lock
  isAnimating: false,
};
