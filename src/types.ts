/**
 * HushWord v2 — Shared Core Types & Platform Declarations
 */

export type Language = 'tr' | 'en';

export type ScreenName = 'setup' | 'ready' | 'play' | 'summary' | 'gameover';

export type PauseReason = 'none' | 'manual' | 'undo';

export type ActionType = 'correct' | 'tabu' | 'pass';

export type SwipeDir = 'correct' | 'forbidden' | 'pass' | null;

export interface Card {
  id: number;
  word: string;
  forbidden: string[];
}

export interface Team {
  name: string;
  score: number;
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
  teams: [Team, Team];
  currentTeamIndex: 0 | 1;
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

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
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
    standalone?: boolean;
    userLanguage?: string;
  }
}
