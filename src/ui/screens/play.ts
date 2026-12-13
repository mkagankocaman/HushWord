import type { Card, PauseReason, SwipeDir, TimerRunState } from '../../types';
import { soundManager } from '../../audio/SoundManager';
import {
  canInteractWithTurn,
  canPassCurrentTurn,
  commitAction,
  endTurn,
  getCurrentDescriber,
  pauseManually,
  resumeGame,
  swipeDirToAction,
  undoLastAction,
} from '../../game/turn';
import { t } from '../../i18n';
import { haptics } from '../../platform/haptics';
import { gameState } from '../../state/gameState';
import { CardStack } from '../card/CardStack';
import { RollingNumber } from '../rollingNumber';
import { TimerRing } from '../timerRing';

let cardStack: CardStack | null = null;
let rollingNumber: RollingNumber | null = null;
let timerRing: TimerRing | null = null;

let isConfirmingEndTurn = false;
let endTurnConfirmTimer: number | null = null;

function resetEndTurnConfirmation(): void {
  isConfirmingEndTurn = false;
  if (endTurnConfirmTimer !== null) {
    window.clearTimeout(endTurnConfirmTimer);
    endTurnConfirmTimer = null;
  }

  const btnFinish = document.getElementById('btn-finish-turn');
  const btnFinishText = document.getElementById('btn-finish-turn-text');
  btnFinish?.classList.remove('is-confirming');
  if (btnFinishText) {
    btnFinishText.textContent = t('endTurnShortBtn');
  }
}

export function applyPlayLanguage(): void {
  const textMap: Record<string, string> = {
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

  const btnFinishText = document.getElementById('btn-finish-turn-text');
  if (btnFinishText) {
    btnFinishText.textContent = isConfirmingEndTurn
      ? t('endTurnConfirmBtn')
      : t('endTurnShortBtn');
  }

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

export function updatePlayTimerState(
  state: TimerRunState,
  remainingMs: number,
  durationMs: number,
): void {
  if (!timerRing) return;

  if (state === 'running') {
    timerRing.start(remainingMs, durationMs);
  } else if (state === 'paused') {
    timerRing.pause();
  } else if (state === 'infinite') {
    timerRing.setInfinite();
  } else {
    timerRing.reset();
  }
}

export function updatePlayTimerUI(
  timeLeft: number,
  duration: number,
  animateDigits = true,
): void {
  const timerBox = document.getElementById('timer-box');

  if (duration === Infinity || timeLeft === Infinity) {
    rollingNumber?.setValue('∞', false);
    timerBox?.classList.remove('timer-warning');
    return;
  }

  rollingNumber?.setValue(timeLeft, animateDigits);

  const isWarning = timeLeft <= 10 && timeLeft > 0 && !gameState.isPaused;
  timerBox?.classList.toggle('timer-warning', isWarning);
}

export function updatePlayPauseIndicator(isPaused: boolean, reason: PauseReason): void {
  const isManualPause = isPaused && reason === 'manual';
  if (isManualPause) {
    resetEndTurnConfirmation();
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
  resetEndTurnConfirmation();

  const activeTeam = gameState.teams[gameState.currentTeamIndex];
  const teamInfoEl = document.getElementById('play-team-info');
  const teamNameEl = document.getElementById('play-team-name');
  if (teamInfoEl) {
    teamInfoEl.dataset.team = String(gameState.currentTeamIndex);
  }
  if (teamNameEl) {
    teamNameEl.textContent = activeTeam?.name ?? '';
  }

  const describer = getCurrentDescriber();
  const describerRow = document.getElementById('play-describer-row');
  const describerNameEl = document.getElementById('play-describer-name');
  if (describerRow && describerNameEl) {
    if (describer) {
      describerNameEl.textContent = describer.name;
      describerRow.classList.remove('hidden');
    } else {
      describerRow.classList.add('hidden');
    }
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
    timerRing?.measure();
  } else {
    timerRing?.setInfinite();
  }
  updatePlayStatsUI();
  updatePlayTimerUI(gameState.timeLeft, gameState.turnDuration, false);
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
  resetEndTurnConfirmation();
  timerRing?.reset();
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
  const timerTextEl = document.getElementById('play-timer');
  if (timerTextEl && !rollingNumber) {
    rollingNumber = new RollingNumber(timerTextEl);
    rollingNumber.setValue(60, false);
  }

  const timerBorderEl = document.getElementById('timer-border') as SVGGeometryElement | null;
  if (timerBorderEl && !timerRing) {
    timerRing = new TimerRing(timerBorderEl);
  }

  const cardContainer = document.getElementById('card-container');
  const edgeGlowRoot = document.getElementById('edge-glow-root');

  if (cardContainer && edgeGlowRoot && !cardStack) {
    cardStack = new CardStack(cardContainer, edgeGlowRoot, {
      onCommit: (dir) => {
        resetEndTurnConfirmation();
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
        resetEndTurnConfirmation();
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

  // Infinite-duration End Turn button with 2-tap inline confirmation ("Emin misin?" / "Sure?")
  document.getElementById('btn-finish-turn')?.addEventListener('click', () => {
    if (!canInteractWithTurn()) return;

    const btnFinish = document.getElementById('btn-finish-turn');
    const btnFinishText = document.getElementById('btn-finish-turn-text');

    if (!isConfirmingEndTurn) {
      isConfirmingEndTurn = true;
      btnFinish?.classList.add('is-confirming');
      if (btnFinishText) {
        btnFinishText.textContent = t('endTurnConfirmBtn');
      }
      soundManager.playUiTick();
      void haptics.trigger('warning');

      if (endTurnConfirmTimer !== null) {
        window.clearTimeout(endTurnConfirmTimer);
      }
      endTurnConfirmTimer = window.setTimeout(() => {
        resetEndTurnConfirmation();
      }, 3000);
      return;
    }

    resetEndTurnConfirmation();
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
          resetEndTurnConfirmation();
          undoLastAction();
        }
        break;
    }
  });
}
