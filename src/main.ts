import './styles/main.css';

import type { Language, ScreenName } from './types';
import { soundManager } from './audio/SoundManager';
import {
  flushPlayedCardsSave,
  getRemainingCount,
  loadAndInitDeck,
  subscribeDeckCount,
} from './deck/deckManager';
import {
  pauseManually,
  resetActiveTurnState,
  resumeGame,
  setTurnCallbacks,
  startTurn,
} from './game/turn';
import { detectInitialLanguage } from './i18n';
import { haptics } from './platform/haptics';
import { initNavigationManager, pushScreenHistory } from './platform/navigation';
import { initVisibilityWakeLock, releaseWakeLock } from './platform/wakeLock';
import { gameState } from './state/gameState';
import { preferences } from './state/preferences';
import { saveLanguage } from './state/storage';
import { hydrateIcons } from './ui/icons';
import { hideCountdownOverlay, runTurnCountdown } from './ui/screens/countdown';
import { initGameOverScreen, renderGameOverScreen } from './ui/screens/gameover';
import {
  applyPauseLanguage,
  hidePauseOverlay,
  initPauseOverlay,
  showPauseOverlay,
} from './ui/screens/pause';
import {
  applyPlayLanguage,
  initPlayScreen,
  preparePlayScreen,
  resetPlayScreen,
  showCardOnPlay,
  updatePlayPauseIndicator,
  updatePlayStatsUI,
  updatePlayTimerState,
  updatePlayTimerUI,
} from './ui/screens/play';
import { applyReadyLanguage, initReadyScreen, renderReadyScreen } from './ui/screens/ready';
import {
  applySetupLanguage,
  closeShufflerModal,
  flushSetupFormSave,
  initSetupScreen,
  isShufflerModalOpen,
  loadSetupFormFromStorage,
  updateDeckCountUI,
} from './ui/screens/setup';
import { dismissSplash, startSplashProgress } from './ui/screens/splash';
import {
  applySummaryLanguage,
  closeReviewModal,
  initSummaryScreen,
  isSummaryReviewModalOpen,
  renderSummaryScreen,
} from './ui/screens/summary';

function getScreenElements(): Record<ScreenName, HTMLElement | null> {
  return {
    setup: document.getElementById('screen-setup'),
    ready: document.getElementById('screen-ready'),
    play: document.getElementById('screen-play'),
    summary: document.getElementById('screen-summary'),
    gameover: document.getElementById('screen-gameover'),
  };
}

function cleanupLegacyServiceWorkers(): void {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        regs.forEach((reg) => void reg.unregister());
      })
      .catch(() => {});
  }
  if ('caches' in window) {
    caches
      .keys()
      .then((keys) => {
        keys
          .filter((k) => k.includes('workbox') || k.includes('hushword'))
          .forEach((k) => void caches.delete(k));
      })
      .catch(() => {});
  }
}

function showScreen(screenName: ScreenName, pushHistory = true): void {
  if (screenName !== 'setup') {
    closeShufflerModal(true);
  }
  gameState.currentScreen = screenName;

  if (pushHistory) {
    pushScreenHistory(screenName);
  }

  const screens = getScreenElements();
  (Object.keys(screens) as ScreenName[]).forEach((key) => {
    const el = screens[key];
    if (!el) return;
    if (key === screenName) {
      el.classList.remove('hidden');
      el.classList.remove('screen-enter');
      void el.offsetWidth;
      el.classList.add('screen-enter');
    } else {
      el.classList.add('hidden');
    }
  });
}

function applyAllLanguageUI(): void {
  document.documentElement.lang = gameState.currentLanguage;
  applySetupLanguage();
  applyReadyLanguage();
  applyPlayLanguage();
  applyPauseLanguage();
  applySummaryLanguage();
}

function exitToSetupMenu(): void {
  closeShufflerModal(true);
  closeReviewModal(true);
  hideCountdownOverlay();
  hidePauseOverlay(true);
  resetActiveTurnState();
  resetPlayScreen();
  void releaseWakeLock();
  updateDeckCountUI(getRemainingCount());
  showScreen('setup');
}

async function switchLanguage(lang: Language): Promise<void> {
  if (gameState.currentLanguage === lang) return;

  flushSetupFormSave();
  flushPlayedCardsSave();

  soundManager.init();
  soundManager.playUiTick();
  void haptics.trigger('tick');

  gameState.currentLanguage = lang;
  saveLanguage(lang);

  applyAllLanguageUI();
  await loadAndInitDeck(lang, false);
}

async function bootstrap(): Promise<void> {
  // 1. Hydrate all tree-shaken Lucide icons, clear legacy SW caches, and start splash
  hydrateIcons(document);
  cleanupLegacyServiceWorkers();
  startSplashProgress();

  // 2. Unlock Web Audio on first user interaction (Safari / iOS)
  const unlockAudio = (): void => {
    soundManager.init();
    window.removeEventListener('pointerdown', unlockAudio);
    window.removeEventListener('touchstart', unlockAudio);
  };
  window.addEventListener('pointerdown', unlockAudio, { passive: true });
  window.addEventListener('touchstart', unlockAudio, { passive: true });

  // Prevent pinch-zoom gestures on mobile
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1) e.preventDefault();
    },
    { passive: false },
  );

  // 3. Preferences store
  preferences.init();

  // 4. Visibility wake-lock auto-pause, debounced storage flushes & hardware back navigation
  window.addEventListener('pagehide', () => {
    flushSetupFormSave();
    flushPlayedCardsSave();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushSetupFormSave();
      flushPlayedCardsSave();
    }
  });

  initVisibilityWakeLock({
    isActivePlay: () => gameState.currentScreen === 'play' && !gameState.isPaused,
    onBackgroundDuringPlay: () => {
      pauseManually();
    },
  });

  initNavigationManager({
    onBackDuringActivePlay: () => {
      pauseManually();
    },
    onBackDuringPausedPlay: () => {
      // Keep the pause overlay open so user can confirm via the 2-tap Main Menu control
      pushScreenHistory('play');
    },
    onBackToSetup: () => {
      if (isShufflerModalOpen()) {
        closeShufflerModal(false);
        pushScreenHistory('setup');
        return;
      }
      if (isSummaryReviewModalOpen()) {
        closeReviewModal(false);
        pushScreenHistory('summary');
        return;
      }
      exitToSetupMenu();
    },
  });

  // 5. Subscribe deck count badge updates
  subscribeDeckCount((remaining) => {
    updateDeckCountUI(remaining);
  });

  // 6. Wire Turn Engine <-> UI screen callbacks
  setTurnCallbacks({
    onTurnStart: (firstCard) => {
      showScreen('play');
      preparePlayScreen(firstCard);
    },
    onCardChange: (card, mode, undoFromDir) => {
      showCardOnPlay(card, mode, undoFromDir);
    },
    onStatsChange: () => {
      updatePlayStatsUI();
    },
    onTimerTick: (timeLeft, duration) => {
      updatePlayTimerUI(timeLeft, duration, true);
    },
    onTimerStateChange: (state, remainingMs, durationMs) => {
      updatePlayTimerState(state, remainingMs, durationMs);
    },
    onPauseChange: (isPaused, reason) => {
      updatePlayPauseIndicator(isPaused, reason);
      if (isPaused && reason === 'manual') {
        showPauseOverlay();
      } else {
        hidePauseOverlay(reason === 'none' && gameState.currentScreen !== 'play');
      }
    },
    onTurnEnd: () => {
      flushPlayedCardsSave();
      hidePauseOverlay(true);
      resetPlayScreen();
      renderSummaryScreen();
      showScreen('summary');
    },
  });

  // 7. Initialize all screen controllers
  initSetupScreen({
    onLanguageChange: switchLanguage,
    onStartGame: () => {
      renderReadyScreen();
      showScreen('ready');
    },
  });

  initReadyScreen({
    onStartTurn: () => {
      runTurnCountdown(() => {
        startTurn();
      });
    },
  });

  initPlayScreen();

  initPauseOverlay({
    onResume: () => {
      resumeGame();
    },
    onExitToMenu: () => {
      exitToSetupMenu();
    },
  });

  initSummaryScreen({
    onNextTurn: (nextScreen) => {
      if (nextScreen === 'gameover') {
        renderGameOverScreen();
        showScreen('gameover');
      } else {
        renderReadyScreen();
        showScreen('ready');
      }
    },
  });

  initGameOverScreen({
    onRestart: () => {
      exitToSetupMenu();
    },
  });

  // 8. Detect initial language, restore saved settings, localize UI & load deck
  gameState.currentLanguage = detectInitialLanguage();
  loadSetupFormFromStorage(gameState.currentLanguage);
  applyAllLanguageUI();

  await loadAndInitDeck(gameState.currentLanguage, false);
  updateDeckCountUI(getRemainingCount());

  // 9. Dismiss splash screen smoothly
  dismissSplash(850);
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => {
    void bootstrap();
  });
} else {
  void bootstrap();
}
