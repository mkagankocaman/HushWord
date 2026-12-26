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
import {
  type ActiveMatchSnapshot,
  clearActiveMatchSnapshot,
  loadActiveMatchSnapshot,
  restoreActiveMatchIntoState,
  saveActiveMatchSnapshot,
} from './state/sessionRecovery';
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
  closeGuideModal,
  closeShufflerModal,
  flushSetupFormSave,
  initSetupScreen,
  isGuideModalOpen,
  isShufflerModalOpen,
  loadSetupFormFromStorage,
  updateDeckCountUI,
} from './ui/screens/setup';
import {
  dismissSplash,
  hideSplashImmediately,
  revealSplashContent,
  startSplashProgress,
} from './ui/screens/splash';
import {
  applySummaryLanguage,
  closeReviewModal,
  initSummaryScreen,
  isSummaryReviewModalOpen,
  renderSummaryScreen,
} from './ui/screens/summary';

const FONT_WARMUP_TEXT = 'HUSHWORD BAŞLA! 0123456789 ÇĞİÖŞÜ';

function isActiveMatchScreen(screenName: ScreenName): boolean {
  return screenName === 'ready' || screenName === 'play' || screenName === 'summary';
}

/**
 * Concurrently warms both latin and latin-ext subsets of Fraunces and Inter
 * with a bounded timeout so Splash never stalls if font loading is slow or unsupported.
 */
async function warmUpAppFonts(timeoutMs = 250): Promise<void> {
  const fontSet = typeof document !== 'undefined' ? document.fonts : undefined;
  if (!fontSet || typeof fontSet.load !== 'function') return;

  const warmupPromise = Promise.allSettled([
    fontSet.load('700 42px "Fraunces Variable"', FONT_WARMUP_TEXT),
    fontSet.load('600 16px "Inter Variable"', FONT_WARMUP_TEXT),
    fontSet.ready,
  ]);

  let timerId: number | null = null;
  try {
    await Promise.race([
      warmupPromise,
      new Promise<void>((resolve) => {
        timerId = window.setTimeout(resolve, timeoutMs);
      }),
    ]);
  } catch {
    // Ignore font loading errors so startup proceeds cleanly
  } finally {
    if (timerId !== null) {
      window.clearTimeout(timerId);
    }
  }
}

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
    closeGuideModal(true);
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

  if (isActiveMatchScreen(screenName)) {
    saveActiveMatchSnapshot(gameState);
  } else {
    clearActiveMatchSnapshot();
  }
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
  closeGuideModal(true);
  closeReviewModal(true);
  hideCountdownOverlay();
  hidePauseOverlay(true);
  resetActiveTurnState();
  resetPlayScreen();
  void releaseWakeLock();
  clearActiveMatchSnapshot();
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

async function recoverActiveMatch(snapshot: ActiveMatchSnapshot): Promise<boolean> {
  void warmUpAppFonts(250);

  gameState.currentLanguage = snapshot.lang;
  saveLanguage(snapshot.lang);
  loadSetupFormFromStorage(snapshot.lang);
  applyAllLanguageUI();

  await loadAndInitDeck(snapshot.lang, false);
  if (!restoreActiveMatchIntoState(snapshot, gameState.rawCards, gameState)) {
    return false;
  }

  if (gameState.currentScreen === 'play') {
    showScreen('play');
    preparePlayScreen(gameState.currentCard);
    updatePlayStatsUI();

    if (gameState.turnDuration !== Infinity) {
      const durationMs = gameState.turnDuration * 1000;
      // Prime and immediately pause TimerRing so it renders at the exact frozen progress position
      updatePlayTimerState('running', gameState.remainingMs, durationMs);
      updatePlayTimerState('paused', gameState.remainingMs, durationMs);
    }

    updatePlayPauseIndicator(true, 'manual');
    showPauseOverlay();
    updateDeckCountUI(getRemainingCount());
    return true;
  }

  if (gameState.currentScreen === 'ready') {
    renderReadyScreen();
    showScreen('ready');
    updateDeckCountUI(getRemainingCount());
    return true;
  }

  if (gameState.currentScreen === 'summary') {
    renderSummaryScreen();
    showScreen('summary');
    updateDeckCountUI(getRemainingCount());
    return true;
  }

  return false;
}

async function bootstrap(): Promise<void> {
  // 1. Hydrate all tree-shaken Lucide icons and clear legacy SW caches
  hydrateIcons(document);
  cleanupLegacyServiceWorkers();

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

  // 3. Preferences store & active-match recovery check before showing/animating Splash
  preferences.init();

  const recoveredSnapshot = loadActiveMatchSnapshot();
  if (recoveredSnapshot) {
    hideSplashImmediately();
  } else {
    clearActiveMatchSnapshot();
    try {
      await warmUpAppFonts(250);
    } finally {
      revealSplashContent();
      startSplashProgress();
    }
  }

  // 4. Visibility wake-lock auto-pause, debounced storage flushes, active-match persistence & back navigation
  window.addEventListener('pagehide', () => {
    flushSetupFormSave();
    flushPlayedCardsSave();
    saveActiveMatchSnapshot(gameState);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushSetupFormSave();
      flushPlayedCardsSave();
      saveActiveMatchSnapshot(gameState);
    }
  });
  window.addEventListener('beforeunload', (event) => {
    if (isActiveMatchScreen(gameState.currentScreen)) {
      event.preventDefault();
      event.returnValue = '';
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
      if (isGuideModalOpen()) {
        closeGuideModal(false);
        pushScreenHistory('setup');
        return;
      }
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
      saveActiveMatchSnapshot(gameState);
    },
    onStatsChange: () => {
      updatePlayStatsUI();
      saveActiveMatchSnapshot(gameState);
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
      saveActiveMatchSnapshot(gameState);
    },
    onTurnEnd: () => {
      flushPlayedCardsSave();
      hidePauseOverlay(true);
      resetPlayScreen();
      renderSummaryScreen();
      showScreen('summary');
      saveActiveMatchSnapshot(gameState);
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
    onHistoryCommitted: () => {
      saveActiveMatchSnapshot(gameState);
    },
  });

  initGameOverScreen({
    onRestart: () => {
      exitToSetupMenu();
    },
  });

  // 8. Restore active match on reload or run cold-boot language/settings/deck initialization
  const recovered = recoveredSnapshot ? await recoverActiveMatch(recoveredSnapshot) : false;
  if (!recovered) {
    if (recoveredSnapshot) {
      clearActiveMatchSnapshot();
    }
    gameState.currentLanguage = detectInitialLanguage();
    loadSetupFormFromStorage(gameState.currentLanguage);
    applyAllLanguageUI();

    await loadAndInitDeck(gameState.currentLanguage, false);
    updateDeckCountUI(getRemainingCount());

    // 9. Dismiss splash screen smoothly
    dismissSplash(850);
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => {
    void bootstrap();
  });
} else {
  void bootstrap();
}
