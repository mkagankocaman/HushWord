import { soundManager } from '../audio/SoundManager';
import { haptics } from '../platform/haptics';
import { gameState } from '../state/gameState';

export interface TurnTimerCallbacks {
  onTick: (timeLeft: number, duration: number) => void;
  onTimeUp: () => void;
}

export interface CountdownCallbacks {
  onStep: (value: number | 'GO') => void;
  onComplete: () => void;
}

let turnTimerId: ReturnType<typeof setInterval> | null = null;
let countdownTimerId: ReturnType<typeof setInterval> | null = null;

export function stopTurnTimer(): void {
  if (turnTimerId !== null) {
    clearInterval(turnTimerId);
    turnTimerId = null;
  }
}

export function stopCountdown(): void {
  if (countdownTimerId !== null) {
    clearInterval(countdownTimerId);
    countdownTimerId = null;
  }
}

export function startTurnTimer(callbacks: TurnTimerCallbacks): void {
  stopTurnTimer();

  if (gameState.turnDuration === Infinity || gameState.timeLeft === Infinity) {
    callbacks.onTick(Infinity, Infinity);
    return;
  }

  gameState.turnEndTime = Date.now() + gameState.timeLeft * 1000;
  gameState.lastTickedSecond = gameState.timeLeft;
  callbacks.onTick(gameState.timeLeft, gameState.turnDuration);

  turnTimerId = setInterval(() => {
    if (gameState.isPaused) return;

    const remaining = Math.max(0, Math.ceil((gameState.turnEndTime - Date.now()) / 1000));

    if (remaining !== gameState.timeLeft) {
      gameState.timeLeft = remaining;
      callbacks.onTick(remaining, gameState.turnDuration);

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

    if (gameState.timeLeft <= 0) {
      stopTurnTimer();
      soundManager.playTimeUp();
      void haptics.trigger('timeup');
      callbacks.onTimeUp();
    }
  }, 100);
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
