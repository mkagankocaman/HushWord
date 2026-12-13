import type { Card, PauseReason, SwipeDir } from '../../types';
import { soundManager } from '../../audio/SoundManager';
import {
  canInteractWithTurn,
  canPassCurrentTurn,
  commitAction,
  endTurn,
  pauseManually,
  resumeGame,
  swipeDirToAction,
  undoLastAction,
} from '../../game/turn';
import { t } from '../../i18n';
import { haptics } from '../../platform/haptics';
import { gameState } from '../../state/gameState';
import { CardStack } from '../card/CardStack';

let cardStack: CardStack | null = null;
let timerPathLength = 228;

function measureTimerPath(): void {
  const timerBorder = document.getElementById('timer-border') as SVGGeometryElement | null;
  if (!timerBorder) return;
  try {
    const len = timerBorder.getTotalLength();
    if (len > 0) {
      timerPathLength = len;
    }
  } catch {
    // Fallback to default approximate perimeter
  }
  timerBorder.style.strokeDasharray = String(timerPathLength);
}

export function applyPlayLanguage(): void {
  const textMap: Record<string, string> = {
    'btn-finish-turn-text': t('endTurnShortBtn'),
    'lbl-stat-correct': t('statCorrect'),
    'lbl-stat-tabu': t('statForbidden'),
    'lbl-stat-pass': t('statPass'),
    'label-correct-btn': t('correctBtn'),
    'play-swipe-hint': t('swipeHint'),
  };

  Object.entries(textMap).forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  });

  const btnFinish = document.getElementById('btn-finish-turn');
  const btnPause = document.getElementById('btn-pause');
  if (btnFinish) {
    btnFinish.title = t('tooltipFinishTurn');
    btnFinish.setAttribute('aria-label', t('tooltipFinishTurn'));
  }
  if (btnPause) {
    btnPause.title = t('tooltipPause');
    btnPause.setAttribute('aria-label', t('tooltipPause'));
  }

  const labelTabu = document.getElementById('label-tabu-btn');
  if (labelTabu) {
    labelTabu.textContent = t('forbiddenBtn', gameState.tabuPenalty);
  }

  const labelPass = document.getElementById('label-pass-btn');
  if (labelPass) {
    const passes =
      gameState.passLimit === Infinity || gameState.turnPassesLeft === Infinity
        ? Infinity
        : gameState.turnPassesLeft;
    labelPass.textContent = t('passBtn', passes);
  }

  cardStack?.updateLabels();
}

export function updatePlayStatsUI(): void {
  const statCorrect = document.getElementById('stat-correct');
  const statTabu = document.getElementById('stat-tabu');
  const statPass = document.getElementById('stat-pass');
  const labelPassBtn = document.getElementById('label-pass-btn');
  const btnPass = document.getElementById('btn-pass');

  if (statCorrect) statCorrect.textContent = String(gameState.turnStats.correct);
  if (statTabu) statTabu.textContent = String(gameState.turnStats.tabu);

  const isInfinitePass =
    gameState.passLimit === Infinity || gameState.turnPassesLeft === Infinity;
  if (statPass) {
    statPass.textContent = isInfinitePass ? '∞' : String(gameState.turnPassesLeft);
  }
  if (labelPassBtn) {
    labelPassBtn.textContent = t(
      'passBtn',
      isInfinitePass ? Infinity : gameState.turnPassesLeft,
    );
  }
  if (btnPass) {
    const exhausted = !canPassCurrentTurn();
    btnPass.classList.toggle('is-exhausted', exhausted);
    btnPass.setAttribute('aria-disabled', String(exhausted));
  }

  cardStack?.setUndoEnabled(Boolean(gameState.lastAction));
}

export function updatePlayTimerUI(timeLeft: number, duration: number): void {
  const timerEl = document.getElementById('play-timer');
  const timerBorder = document.getElementById('timer-border') as SVGGeometryElement | null;
  const timerBox = document.getElementById('timer-box');

  if (!timerEl) return;

  if (duration === Infinity || timeLeft === Infinity) {
    timerEl.textContent = '∞';
    if (timerBorder) {
      timerBorder.style.strokeDashoffset = '0';
    }
    timerBox?.classList.remove('timer-warning');
    return;
  }

  timerEl.textContent = String(timeLeft);

  if (timerBorder && timerPathLength > 0) {
    const progress = duration > 0 ? Math.max(0, Math.min(1, timeLeft / duration)) : 0;
    const offset = timerPathLength * (1 - progress);
    timerBorder.style.strokeDashoffset = String(offset);
  }

  const isWarning = timeLeft <= 10 && timeLeft > 0 && !gameState.isPaused;
  timerBox?.classList.toggle('timer-warning', isWarning);
}

export function updatePlayPauseIndicator(isPaused: boolean, reason: PauseReason): void {
  const isManualPause = isPaused && reason === 'manual';
  if (isManualPause) {
    cardStack?.resetInteraction();
  }

  const cardContainer = document.getElementById('card-container');
  cardContainer?.classList.toggle('is-pause-masked', isManualPause);

  const timerBox = document.getElementById('timer-box');
  if (!timerBox) return;

  const showPausedGlow = isPaused && reason !== 'none';
  timerBox.classList.toggle('timer-paused-glow', showPausedGlow);
  if (showPausedGlow) {
    timerBox.classList.remove('timer-warning');
  }
}

export function preparePlayScreen(firstCard: Card | null): void {
  const activeTeam = gameState.teams[gameState.currentTeamIndex];

  const teamNameEl = document.getElementById('play-team-name');
  const teamBadgeEl = document.getElementById('play-team-badge');
  if (teamNameEl) teamNameEl.textContent = activeTeam.name;
  if (teamBadgeEl) {
    teamBadgeEl.style.backgroundColor =
      gameState.currentTeamIndex === 0 ? 'var(--team-a)' : 'var(--team-b)';
  }

  const labelTabu = document.getElementById('label-tabu-btn');
  if (labelTabu) {
    labelTabu.textContent = t('forbiddenBtn', gameState.tabuPenalty);
  }

  const isInfiniteTurn = gameState.turnDuration === Infinity;
  const btnFinish = document.getElementById('btn-finish-turn');
  const timerBox = document.getElementById('timer-box');
  btnFinish?.classList.toggle('hidden', !isInfiniteTurn);
  timerBox?.classList.toggle('hidden', isInfiniteTurn);

  document.getElementById('card-container')?.classList.remove('is-pause-masked');
  if (!isInfiniteTurn) {
    measureTimerPath();
  }
  updatePlayStatsUI();
  updatePlayTimerUI(gameState.timeLeft, gameState.turnDuration);
  cardStack?.resetInteraction();
  cardStack?.setUndoEnabled(false);

  if (firstCard) {
    cardStack?.showCard(firstCard, 'instant');
  }
}

export function showCardOnPlay(
  card: Card | null,
  mode: 'instant' | 'flip' | 'advance' | 'undo',
  undoFromDir?: Exclude<SwipeDir, null>,
): void {
  if (!card) return;
  const stackMode = mode === 'flip' ? 'advance' : mode;
  cardStack?.showCard(card, stackMode, undoFromDir);
}

export function resetPlayScreen(): void {
  cardStack?.resetInteraction();
  document.getElementById('card-container')?.classList.remove('is-pause-masked');
  const timerBox = document.getElementById('timer-box');
  timerBox?.classList.remove('timer-paused-glow', 'timer-warning');
}

function triggerPassAction(): void {
  if (!canInteractWithTurn() || !cardStack) return;
  if (canPassCurrentTurn()) {
    cardStack.flingAndCommit('pass');
  } else {
    cardStack.nudgeNoPass();
  }
}

export function initPlayScreen(): void {
  const cardContainer = document.getElementById('card-container');
  const edgeGlowRoot = document.getElementById('edge-glow-root');

  if (cardContainer && edgeGlowRoot && !cardStack) {
    cardStack = new CardStack(cardContainer, edgeGlowRoot, {
      onCommit: (dir) => {
        commitAction(swipeDirToAction(dir), dir);
      },
      onNoPassAttempt: () => {
        soundManager.playNoPass();
        void haptics.trigger('nopass');
      },
      onThresholdCross: () => {
        void haptics.trigger('tick');
      },
      onCardFlip: () => {
        soundManager.playCardFlip();
      },
      canInteract: () => canInteractWithTurn(),
      canPass: () => canPassCurrentTurn(),
      getLabels: () => ({
        correct: t('stampCorrect'),
        forbidden: t('stampForbidden'),
        pass: t('stampPass'),
        noPass: t('stampNoPass'),
        undo: t('undoBtn'),
        undoTitle: t('undoTitle'),
      }),
      onUndoClick: () => {
        if (!canInteractWithTurn() || !gameState.lastAction) return;
        undoLastAction();
      },
    });
  }

  // Pause toggle button
  document.getElementById('btn-pause')?.addEventListener('click', () => {
    soundManager.playUiTick();
    if (gameState.isPaused && gameState.pauseReason === 'manual') {
      resumeGame();
    } else {
      pauseManually();
    }
  });

  // Infinite-duration End Turn button
  document.getElementById('btn-finish-turn')?.addEventListener('click', () => {
    if (!canInteractWithTurn()) return;
    endTurn(true);
  });

  // Compact bottom action buttons share the exact same fling animation as swipe
  document.getElementById('btn-correct')?.addEventListener('click', () => {
    if (!canInteractWithTurn() || !cardStack) return;
    cardStack.flingAndCommit('correct');
  });

  document.getElementById('btn-tabu')?.addEventListener('click', () => {
    if (!canInteractWithTurn() || !cardStack) return;
    cardStack.flingAndCommit('forbidden');
  });

  document.getElementById('btn-pass')?.addEventListener('click', () => {
    triggerPassAction();
  });

  // Desktop keyboard shortcuts while on the Play screen
  window.addEventListener('keydown', (event: KeyboardEvent) => {
    if (gameState.currentScreen !== 'play') return;

    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    if (event.key === ' ' || event.key === 'Escape') {
      event.preventDefault();
      if (gameState.isPaused && gameState.pauseReason === 'manual') {
        resumeGame();
      } else if (!gameState.isAnimating) {
        pauseManually();
      }
      return;
    }

    if (!canInteractWithTurn()) return;

    switch (event.key) {
      case 'ArrowRight':
        event.preventDefault();
        cardStack?.flingAndCommit('correct');
        break;
      case 'ArrowLeft':
        event.preventDefault();
        cardStack?.flingAndCommit('forbidden');
        break;
      case 'ArrowUp':
      case 'ArrowDown':
        event.preventDefault();
        triggerPassAction();
        break;
      case 'z':
      case 'Z':
      case 'Backspace':
        if (gameState.lastAction) {
          event.preventDefault();
          undoLastAction();
        }
        break;
    }
  });
}
