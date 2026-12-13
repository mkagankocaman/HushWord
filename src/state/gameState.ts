import { PLAYERS_PER_TEAM_MAX, type GameState, type Player, type PlayerStats, type Team } from '../types';

export function createEmptyPlayerStats(): PlayerStats {
  return {
    correct: 0,
    tabu: 0,
    pass: 0,
    turns: 0,
  };
}

export function createTeam(name: string, playerNames: readonly string[] = []): Team {
  const players: Player[] = [];
  for (const raw of playerNames) {
    if (players.length >= PLAYERS_PER_TEAM_MAX) break;
    const trimmed = raw.trim().slice(0, 16);
    if (!trimmed) continue;
    players.push({
      name: trimmed,
      stats: createEmptyPlayerStats(),
    });
  }

  return {
    name,
    score: 0,
    players,
    nextDescriberIdx: 0,
  };
}

export const gameState: GameState = {
  currentLanguage: 'en',
  currentScreen: 'setup',
  teams: [createTeam('Team 1'), createTeam('Team 2')],
  currentTeamIndex: 0,
  turnDescriberIdx: null,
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
  remainingMs: 60_000,
  lastTickedSecond: null,
  turnEndTime: 0,
  turnInitialTeamScore: 0,

  // Pause state
  pauseReason: 'none',
  isPaused: false,

  // Animation / interaction lock
  isAnimating: false,
};
