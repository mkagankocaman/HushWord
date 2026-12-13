import { animate } from 'motion';
import { startCountdown, stopCountdown } from '../../game/timer';
import { t } from '../../i18n';
import { gameState } from '../../state/gameState';
import { setReadyStartEnabled } from './ready';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function hideCountdownOverlay(): void {
  stopCountdown();
  const overlay = document.getElementById('countdown-overlay');
  if (overlay) {
    overlay.classList.add('hidden');
  }
  setReadyStartEnabled(true);
}

/**
 * Runs the full-screen 3-2-1-GO countdown with Fraunces spring pops.
 */
export function runTurnCountdown(onComplete: () => void): void {
  const overlay = document.getElementById('countdown-overlay');
  const numberEl = document.getElementById('countdown-number');
  const teamTitle = document.getElementById('countdown-team-title');

  if (!overlay || !numberEl || !teamTitle) {
    onComplete();
    return;
  }

  setReadyStartEnabled(false);

  const activeTeam = gameState.teams[gameState.currentTeamIndex];
  teamTitle.textContent = t('getReadyTitle', activeTeam.name);

  overlay.classList.remove('hidden');

  if (!prefersReducedMotion()) {
    animate(overlay, { opacity: [0, 1] }, { duration: 0.18, ease: 'easeOut' });
  } else {
    overlay.style.opacity = '1';
  }

  startCountdown({
    onStep: (val) => {
      const isGo = val === 'GO';
      numberEl.textContent = isGo ? t('countdownStart') : String(val);
      numberEl.classList.toggle('is-go', isGo);

      if (!prefersReducedMotion()) {
        animate(
          numberEl,
          { scale: [0.68, 1], opacity: [0, 1] },
          { type: 'spring', stiffness: 460, damping: 24 },
        );
      }
    },
    onComplete: () => {
      overlay.classList.add('hidden');
      setReadyStartEnabled(true);
      onComplete();
    },
  });
}
