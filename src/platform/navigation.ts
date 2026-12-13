import type { ScreenName } from '../types';
import { gameState } from '../state/gameState';

export interface NavigationCallbacks {
  onBackDuringActivePlay: () => void;
  onBackDuringPausedPlay: () => void;
  onBackToSetup: () => void;
}

let initialized = false;

export function pushScreenHistory(screen: ScreenName): void {
  try {
    window.history.pushState({ screen }, '');
  } catch {
    // Ignore history API restrictions in embedded webviews
  }
}

export function initNavigationManager(callbacks: NavigationCallbacks): void {
  if (initialized) return;
  initialized = true;

  try {
    window.history.replaceState({ screen: 'setup' }, '');
  } catch {
    // Ignore history API restrictions
  }

  const handleBack = (): void => {
    if (gameState.currentScreen === 'play') {
      if (!gameState.isPaused || gameState.pauseReason !== 'manual') {
        callbacks.onBackDuringActivePlay();
        pushScreenHistory('play');
      } else {
        callbacks.onBackDuringPausedPlay();
      }
      return;
    }

    if (
      gameState.currentScreen === 'ready' ||
      gameState.currentScreen === 'summary' ||
      gameState.currentScreen === 'gameover'
    ) {
      callbacks.onBackToSetup();
      return;
    }

    if (gameState.currentScreen === 'setup') {
      window.Capacitor?.Plugins?.App?.exitApp();
    }
  };

  window.addEventListener('popstate', handleBack);

  const capApp = window.Capacitor?.Plugins?.App;
  if (capApp) {
    capApp.addListener('backButton', handleBack);
  }
}
