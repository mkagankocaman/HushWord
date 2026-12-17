import { startCountdown, stopCountdown } from '../../game/timer';
import { getCurrentDescriber } from '../../game/turn';
import { t } from '../../i18n';
import { gameState } from '../../state/gameState';
import { type CompositorAnimHandle, runFade, runSpring } from '../card/compositorAnim';
import { prefersReducedMotion } from '../motionPrefs';
import { setReadyStartEnabled } from './ready';

let activeOverlayAnim: CompositorAnimHandle | null = null;
let activeNumberAnim: CompositorAnimHandle | null = null;

function stopCountdownAnimations(): void {
  activeOverlayAnim?.stop();
  activeOverlayAnim = null;
  activeNumberAnim?.stop();
  activeNumberAnim = null;
}

export function hideCountdownOverlay(): void {
  stopCountdown();
  stopCountdownAnimations();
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
  const describerEl = document.getElementById('countdown-describer');

  if (!overlay || !numberEl || !teamTitle) {
    onComplete();
    return;
  }

  setReadyStartEnabled(false);
  stopCountdownAnimations();

  const activeTeam = gameState.teams[gameState.currentTeamIndex];
  teamTitle.textContent = t('getReadyTitle', activeTeam?.name ?? '');

  const describer = getCurrentDescriber();
  if (describerEl) {
    if (describer) {
      describerEl.textContent = t('getReadyDescriber', describer.name);
      describerEl.classList.remove('hidden');
    } else {
      describerEl.classList.add('hidden');
    }
  }

  overlay.classList.remove('hidden');

  if (!prefersReducedMotion()) {
    activeOverlayAnim = runFade(overlay, 0, 1, 180, 'ease-out');
  } else {
    overlay.style.opacity = '1';
  }

  startCountdown({
    onStep: (val) => {
      const isGo = val === 'GO';
      numberEl.textContent = isGo ? t('countdownStart') : String(val);
      numberEl.classList.toggle('is-go', isGo);

      if (!prefersReducedMotion()) {
        activeNumberAnim = runSpring(
          numberEl,
          { x: 0, y: 0, rot: 0, scale: 0.68, opacity: 0 },
          { x: 0, y: 0, rot: 0, scale: 1, opacity: 1 },
          { stiffness: 460, damping: 24 },
          { cancel: activeNumberAnim },
        );
      } else {
        activeNumberAnim?.stop();
        activeNumberAnim = null;
        numberEl.style.opacity = '1';
        numberEl.style.transform = 'none';
      }
    },
    onComplete: () => {
      stopCountdownAnimations();
      overlay.classList.add('hidden');
      setReadyStartEnabled(true);
      onComplete();
    },
  });
}
