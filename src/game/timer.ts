import type { TimerRunState } from '../types';
import { soundManager } from '../audio/SoundManager';
import { haptics } from '../platform/haptics';
import { gameState } from '../state/gameState';

export interface TurnTimerCallbacks {
  onTick: (timeLeft: number, duration: number, remainingMs: number) => void;
  onTimeUp: () => void;
  onStateChange?: (state: TimerRunState, remainingMs: number, durationMs: number) => void;
}

export interface CountdownCallbacks {
  onStep: (value: number | 'GO') => void;
  onComplete: () => void;
}

let turnTimerId: ReturnType<typeof setTimeout> | null = null;
let countdownTimerId: ReturnType<typeof setInterval> | null = null;

function clearTurnTimeout(): void {
  if (turnTimerId !== null) {
    clearTimeout(turnTimerId);
    turnTimerId = null;
  }
}

export function stopTurnTimer(
  onStateChange?: TurnTimerCallbacks['onStateChange'],
): void {
  clearTurnTimeout();
  const durationMs =
    gameState.turnDuration === Infinity ? Infinity : gameState.turnDuration * 1000;
  onStateChange?.('stopped', 0, durationMs);
}

/**
 * Freezes exact remaining milliseconds at pause/undo so resuming never grants
 * rounded-up fractional seconds and the linear TimerRing resumes seamlessly.
 */
export function pauseTurnTimer(
  onStateChange?: TurnTimerCallbacks['onStateChange'],
): number {
  const wasRunning = turnTimerId !== null;
  clearTurnTimeout();

  if (gameState.turnDuration === Infinity || gameState.remainingMs === Infinity) {
    gameState.remainingMs = Infinity;
    gameState.timeLeft = Infinity;
    onStateChange?.('infinite', Infinity, Infinity);
    return Infinity;
  }

  if (wasRunning && gameState.turnEndTime > 0) {
    gameState.remainingMs = Math.max(0, gameState.turnEndTime - Date.now());
    gameState.timeLeft = Math.ceil(gameState.remainingMs / 1000);
  }

  const durationMs = gameState.turnDuration * 1000;
  onStateChange?.('paused', gameState.remainingMs, durationMs);
  return gameState.remainingMs;
}

export function stopCountdown(): void {
  if (countdownTimerId !== null) {
    clearInterval(countdownTimerId);
    countdownTimerId = null;
  }
}

export function startTurnTimer(callbacks: TurnTimerCallbacks): void {
  clearTurnTimeout();

  if (
    gameState.turnDuration === Infinity ||
    gameState.remainingMs === Infinity ||
    gameState.timeLeft === Infinity
  ) {
    gameState.remainingMs = Infinity;
    gameState.timeLeft = Infinity;
    callbacks.onStateChange?.('infinite', Infinity, Infinity);
    callbacks.onTick(Infinity, Infinity, Infinity);
    return;
  }

  const durationMs = gameState.turnDuration * 1000;
  const startRemainingMs =
    Number.isFinite(gameState.remainingMs) && gameState.remainingMs >= 0
      ? gameState.remainingMs
      : Math.max(0, gameState.timeLeft * 1000);

  gameState.remainingMs = startRemainingMs;
  gameState.turnEndTime = Date.now() + startRemainingMs;
  gameState.timeLeft = Math.max(0, Math.ceil(startRemainingMs / 1000));
  gameState.lastTickedSecond = gameState.timeLeft;

  callbacks.onStateChange?.('running', startRemainingMs, durationMs);
  callbacks.onTick(gameState.timeLeft, gameState.turnDuration, startRemainingMs);

  const scheduleNextTick = (currentRemainingMs: number, currentRemainingSec: number): void => {
    // Align each wakeup to the next whole-second boundary (+4ms guard) to eliminate 10Hz polling.
    const delay =
      currentRemainingSec <= 0
        ? 0
        : Math.max(
            16,
            Math.min(1000, currentRemainingMs - (currentRemainingSec - 1) * 1000 + 4),
          );
    turnTimerId = setTimeout(onTimeout, delay);
  };

  const onTimeout = (): void => {
    turnTimerId = null;
    if (gameState.isPaused) return;

    const remainingMs = Math.max(0, gameState.turnEndTime - Date.now());
    gameState.remainingMs = remainingMs;
    const remaining = Math.max(0, Math.ceil(remainingMs / 1000));

    if (remaining !== gameState.timeLeft) {
      gameState.timeLeft = remaining;
      callbacks.onTick(remaining, gameState.turnDuration, remainingMs);

      if (gameState.lastTickedSecond !== remaining) {
        gameState.lastTickedSecond = remaining;

        if (remaining <= 10 && remaining > 3) {
          soundManager.playCountdownTick();
        } else if (remaining <= 3 && remaining > 0) {
          soundManager.playUrgentTick(remaining);
          void haptics.trigger('warning');
        }
      }
    }

    if (remainingMs <= 0 || gameState.timeLeft <= 0) {
      clearTurnTimeout();
      gameState.remainingMs = 0;
      gameState.timeLeft = 0;
      callbacks.onStateChange?.('stopped', 0, durationMs);
      soundManager.playTimeUp();
      void haptics.trigger('timeup');
      callbacks.onTimeUp();
      return;
    }

    scheduleNextTick(remainingMs, remaining);
  };

  if (!gameState.isPaused) {
    scheduleNextTick(startRemainingMs, gameState.timeLeft);
  }
}

/**
 * Runs the 3-2-1-GO pre-turn countdown with synchronized audio and haptics.
 */
export function startCountdown(callbacks: CountdownCallbacks): void {
  stopCountdown();
  soundManager.init();

  let count = 3;

  const emitStep = (val: number | 'GO'): void => {
    callbacks.onStep(val);
    if (val === 'GO') {
      soundManager.playStartChime();
      void haptics.trigger('correct');
    } else {
      soundManager.playCountdownStep(val);
      void haptics.trigger('warning');
    }
  };

  emitStep(count);

  countdownTimerId = setInterval(() => {
    count--;
    if (count > 0) {
      emitStep(count);
    } else if (count === 0) {
      emitStep('GO');
    } else {
      stopCountdown();
      callbacks.onComplete();
    }
  }, 850);
}
