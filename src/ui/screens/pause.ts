import { soundManager } from '../../audio/SoundManager';
import { getCurrentDescriber } from '../../game/turn';
import { t } from '../../i18n';
import { haptics } from '../../platform/haptics';
import { gameState } from '../../state/gameState';
import { preferences } from '../../state/preferences';
import {
  type CompositorAnimHandle,
  formatTransform,
  runFade,
  runSpring,
  runWaapi,
} from '../card/compositorAnim';
import { mountIcon } from '../icons';
import { prefersReducedMotion } from '../motionPrefs';

export interface PauseOverlayCallbacks {
  onResume: () => void;
  onExitToMenu: () => void;
}

let isConfirmingExit = false;
let confirmResetTimer: number | null = null;
let isOverlayVisible = false;
let activeOverlayAnim: CompositorAnimHandle | null = null;
let activeSheetAnim: CompositorAnimHandle | null = null;

function stopPauseAnimations(): void {
  activeOverlayAnim?.stop();
  activeOverlayAnim = null;
  activeSheetAnim?.stop();
  activeSheetAnim = null;
}

function resetExitConfirmation(): void {
  isConfirmingExit = false;
  if (confirmResetTimer !== null) {
    window.clearTimeout(confirmResetTimer);
    confirmResetTimer = null;
  }

  const btnMenu = document.getElementById('btn-main-menu');
  const btnMenuText = document.getElementById('btn-main-menu-text');
  if (btnMenu) btnMenu.classList.remove('is-confirming');
  if (btnMenuText) btnMenuText.textContent = t('mainMenuBtn');
}

export function syncPauseToggles(): void {
  const soundEnabled = preferences.getSound();
  const hapticsEnabled = preferences.getHaptics();

  const btnSound = document.getElementById('btn-pause-sound');
  const iconSound = document.getElementById('icon-pause-sound');
  if (btnSound) {
    btnSound.setAttribute('aria-checked', String(soundEnabled));
  }
  mountIcon(iconSound, soundEnabled ? 'volume2' : 'volumeX');

  const btnHaptics = document.getElementById('btn-pause-haptics');
  const iconHaptics = document.getElementById('icon-pause-haptics');
  if (btnHaptics) {
    btnHaptics.setAttribute('aria-checked', String(hapticsEnabled));
  }
  mountIcon(iconHaptics, hapticsEnabled ? 'vibrate' : 'vibrateOff');
}

export function applyPauseLanguage(): void {
  const textMap: Record<string, string> = {
    'pause-title': t('pauseTitle'),
    'pause-subtitle': t('pauseSubtitle'),
    'pause-score-label': t('pauseScoreLabel'),
    'btn-resume-text': t('resumeBtn'),
    'lbl-pause-sound': t('soundLabelShort'),
    'lbl-pause-haptics': t('hapticsLabelShort'),
  };

  Object.entries(textMap).forEach(([id, value]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  });

  const btnMenuText = document.getElementById('btn-main-menu-text');
  if (btnMenuText) {
    btnMenuText.textContent = isConfirmingExit ? t('pauseExitConfirmBtn') : t('mainMenuBtn');
  }

  const btnSound = document.getElementById('btn-pause-sound');
  const btnHaptics = document.getElementById('btn-pause-haptics');
  if (btnSound) btnSound.title = t('tooltipSoundPause');
  if (btnHaptics) btnHaptics.title = t('tooltipHapticsPause');
}

function updatePauseCardSnapshot(): void {
  const activeTeam = gameState.teams[gameState.currentTeamIndex];

  const teamPill = document.getElementById('pause-team-pill');
  if (teamPill) {
    teamPill.dataset.team = String(gameState.currentTeamIndex);
  }

  const teamNameEl = document.getElementById('pause-team-name');
  if (teamNameEl) teamNameEl.textContent = activeTeam?.name ?? '';

  const describer = getCurrentDescriber();
  const describerPill = document.getElementById('pause-describer-pill');
  const describerName = document.getElementById('pause-describer-name');
  if (describerPill && describerName) {
    if (describer) {
      describerName.textContent = describer.name;
      describerPill.classList.remove('hidden');
    } else {
      describerPill.classList.add('hidden');
    }
  }

  const isInfinite = gameState.turnDuration === Infinity || gameState.timeLeft === Infinity;
  const timeValEl = document.getElementById('pause-time-value');
  const timeUnitEl = document.getElementById('pause-time-unit');

  if (timeValEl) {
    timeValEl.textContent = isInfinite ? '∞' : String(gameState.timeLeft);
  }
  if (timeUnitEl) {
    timeUnitEl.textContent = isInfinite ? t('infinite') : t('secondsUnit');
  }

  const scoresRow = document.getElementById('pause-scores-row');
  if (scoresRow) {
    scoresRow.textContent = '';
    gameState.teams.forEach((team, idx) => {
      const item = document.createElement('div');
      item.className = 'pause-score-item';
      item.dataset.team = String(idx);

      const dot = document.createElement('span');
      dot.className = 'team-dot team-dot-scoped';

      const nameEl = document.createElement('span');
      nameEl.className = 'pause-score-team truncate';
      nameEl.textContent = team.name;

      const scoreEl = document.createElement('span');
      scoreEl.className = 'pause-score-num';
      scoreEl.textContent = String(team.score);

      item.appendChild(dot);
      item.appendChild(nameEl);
      item.appendChild(scoreEl);
      scoresRow.appendChild(item);
    });
  }
}

export function showPauseOverlay(): void {
  const overlay = document.getElementById('pause-overlay');
  const sheet = document.getElementById('pause-sheet');
  if (!overlay) return;

  isOverlayVisible = true;
  resetExitConfirmation();
  updatePauseCardSnapshot();
  syncPauseToggles();
  stopPauseAnimations();

  overlay.classList.remove('hidden');

  if (prefersReducedMotion()) {
    overlay.style.opacity = '1';
    if (sheet) {
      sheet.style.opacity = '1';
      sheet.style.transform = 'none';
    }
    return;
  }

  activeOverlayAnim = runFade(overlay, 0, 1, 200, 'ease-out');
  if (sheet) {
    activeSheetAnim = runSpring(
      sheet,
      { x: 0, y: 0, rot: 0, scale: 0.95, opacity: 0 },
      { x: 0, y: 0, rot: 0, scale: 1, opacity: 1 },
      { stiffness: 420, damping: 30 },
    );
  }
}

export function hidePauseOverlay(immediate = false): void {
  const overlay = document.getElementById('pause-overlay');
  const sheet = document.getElementById('pause-sheet');
  resetExitConfirmation();

  if (!overlay) return;
  if (!isOverlayVisible && overlay.classList.contains('hidden')) return;
  isOverlayVisible = false;
  stopPauseAnimations();

  if (immediate || prefersReducedMotion()) {
    overlay.classList.add('hidden');
    return;
  }

  const fadeHandle = runFade(overlay, 1, 0, 160, 'ease-in');
  activeOverlayAnim = fadeHandle;

  if (sheet) {
    activeSheetAnim = runWaapi(
      sheet,
      [
        { transform: formatTransform({ x: 0, y: 0, rot: 0, scale: 1 }), opacity: 1 },
        { transform: formatTransform({ x: 0, y: 0, rot: 0, scale: 0.96 }), opacity: 0 },
      ],
      { duration: 160, easing: 'ease-in', fill: 'forwards' },
    );
  }

  void fadeHandle.finished.then(() => {
    if (!isOverlayVisible && activeOverlayAnim === fadeHandle) {
      stopPauseAnimations();
      overlay.classList.add('hidden');
    }
  });
}

export function initPauseOverlay(callbacks: PauseOverlayCallbacks): void {
  const btnResume = document.getElementById('btn-resume');
  const btnSound = document.getElementById('btn-pause-sound');
  const btnHaptics = document.getElementById('btn-pause-haptics');
  const btnMainMenu = document.getElementById('btn-main-menu');
  const btnMainMenuText = document.getElementById('btn-main-menu-text');

  preferences.subscribe(syncPauseToggles);
  syncPauseToggles();

  btnResume?.addEventListener('click', () => {
    soundManager.playUiTick();
    callbacks.onResume();
  });

  btnSound?.addEventListener('click', () => {
    const next = !preferences.getSound();
    preferences.setSound(next);
    if (next) {
      soundManager.init();
      soundManager.playUiTick();
    }
    void haptics.trigger('tick');
  });

  btnHaptics?.addEventListener('click', () => {
    const next = !preferences.getHaptics();
    preferences.setHaptics(next);
    soundManager.playUiTick();
    if (next) {
      void haptics.trigger('pass');
    }
  });

  // 2-tap inline confirmation ("Emin misin? Çık" / "Confirm Exit") resetting after 3s
  btnMainMenu?.addEventListener('click', () => {
    if (!isConfirmingExit) {
      isConfirmingExit = true;
      btnMainMenu.classList.add('is-confirming');
      if (btnMainMenuText) {
        btnMainMenuText.textContent = t('pauseExitConfirmBtn');
      }
      soundManager.playUiTick();
      void haptics.trigger('warning');

      if (confirmResetTimer !== null) {
        window.clearTimeout(confirmResetTimer);
      }
      confirmResetTimer = window.setTimeout(() => {
        resetExitConfirmation();
      }, 3000);
      return;
    }

    resetExitConfirmation();
    soundManager.playUiTick();
    void haptics.trigger('pass');
    callbacks.onExitToMenu();
  });
}
