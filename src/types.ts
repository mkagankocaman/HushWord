/**
 * HushWord v2.3 — Shared Core Types & Platform Declarations
 */

export const TEAM_COUNT_MIN = 2;
export const TEAM_COUNT_MAX = 4;
export const PLAYERS_PER_TEAM_MAX = 10;

export type Language = 'tr' | 'en';

export type ScreenName = 'setup' | 'ready' | 'play' | 'summary' | 'gameover';

export type PauseReason = 'none' | 'manual' | 'undo';

export type ActionType = 'correct' | 'tabu' | 'pass';

export type SwipeDir = 'correct' | 'forbidden' | 'pass' | null;

export type TimerRunState = 'running' | 'paused' | 'stopped' | 'infinite';

export interface Card {
  id: number;
  word: string;
  forbidden: string[];
}

export interface PlayerStats {
  correct: number;
  tabu: number;
  pass: number;
  turns: number;
}

export interface Player {
  name: string;
  stats: PlayerStats;
}

export interface Team {
  name: string;
  score: number;
  players: Player[];
  nextDescriberIdx: number;
}

export interface SavedTeamConfig {
  name: string;
  players: string[];
}

export interface TurnHistoryItem {
  card: Card;
  type: ActionType;
}

export interface LastAction {
  type: ActionType;
  card: Card;
  swipeDir?: Exclude<SwipeDir, null>;
}

export interface TurnStats {
  correct: number;
  tabu: number;
}

export interface GameState {
  currentLanguage: Language;
  currentScreen: ScreenName;
  teams: Team[];
  currentTeamIndex: number;
  turnDescriberIdx: number | null;
  turnDuration: number;
  totalRounds: number;
  tabuPenalty: number;
  passLimit: number;
  currentRound: number;

  // Deck management
  rawCards: Card[];
  availableCards: Card[];
  playedCardIds: Set<number>;
  currentCard: Card | null;

  // Active turn state
  turnPassesLeft: number;
  turnStats: TurnStats;
  turnHistory: TurnHistoryItem[];
  lastAction: LastAction | null;
  timeLeft: number;
  remainingMs: number;
  lastTickedSecond: number | null;
  turnEndTime: number;
  turnInitialTeamScore: number;

  // Pause state
  pauseReason: PauseReason;
  isPaused: boolean;

  // Animation / interaction lock
  isAnimating: boolean;
}

export interface SavedSettings {
  teamCount?: number;
  teams?: SavedTeamConfig[];
  // Legacy v1/v2 team keys retained for automatic migration
  team1?: string;
  team2?: string;
  time?: number | 'infinity';
  rounds?: number | 'infinity';
  tabuPenalty?: number;
  passLimit?: number | 'infinity';
}

export interface CapacitorHapticsPlugin {
  notification(options: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }): Promise<void>;
  impact(options: { style: 'HEAVY' | 'MEDIUM' | 'LIGHT' }): Promise<void>;
}

export interface CapacitorAppPlugin {
  addListener(
    eventName: 'backButton',
    listenerFunc: () => void,
  ): Promise<{ remove: () => Promise<void> }> | void;
  exitApp(): Promise<void> | void;
}

declare global {
  interface Window {
    Capacitor?: {
      Plugins?: {
        Haptics?: CapacitorHapticsPlugin;
        App?: CapacitorAppPlugin;
      };
    };
  }

  interface Navigator {
    userLanguage?: string;
  }
}
