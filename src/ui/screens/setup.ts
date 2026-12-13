import type { Language } from '../../types';
import { soundManager } from '../../audio/SoundManager';
import { initDeckPool } from '../../deck/deckManager';
import { isDefaultTeamName, t } from '../../i18n';
import { haptics } from '../../platform/haptics';
import { gameState } from '../../state/gameState';
import { preferences } from '../../state/preferences';
import { loadSavedSettings, saveSettings } from '../../state/storage';

export interface SetupScreenCallbacks {
  onLanguageChange: (lang: Language) => Promise<void>;
  onStartGame: () => void;
}

let resetDeckTimer: number | null = null;

function updateSliderTrackFill(slider: HTMLInputElement | null): void {
  if (!slider) return;
  const min = parseFloat(slider.min) || 0;
  const max = parseFloat(slider.max) || 100;
  const val = parseFloat(slider.value) || 0;
  const pct = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
  slider.style.setProperty('--slider-fill', `${pct}%`);
}

function getTabuPenaltyValue(): number {
  const el = document.getElementById('input-tabu-penalty') as HTMLInputElement | null;
  if (!el) return 1;
  const parsed = parseInt(el.value, 10);
  if (Number.isNaN(parsed)) return 1;
  return Math.max(0, Math.min(10, parsed));
}

function updateSettingsSummary(): void {
  const summaryEl = document.getElementById('setup-settings-summary');
  if (!summaryEl) return;

  const inputTime = document.getElementById('input-time') as HTMLInputElement | null;
  const inputRounds = document.getElementById('input-rounds') as HTMLInputElement | null;
  const inputPass = document.getElementById('input-pass-limit') as HTMLInputElement | null;

  const timeVal = parseInt(inputTime?.value ?? '60', 10);
  const roundsVal = parseInt(inputRounds?.value ?? '3', 10);
  const passVal = parseInt(inputPass?.value ?? '3', 10);
  const penaltyVal = getTabuPenaltyValue();

  const timeStr = timeVal >= 135 ? '∞' : `${timeVal}${t('secondsShortUnit')}`;
  const roundsStr = roundsVal >= 21 ? `∞ ${t('roundsUnit')}` : `${roundsVal} ${t('roundsUnit')}`;
  const passStr = passVal >= 11 ? `∞ ${t('passUnit')}` : `${passVal} ${t('passUnit')}`;
  const penaltyStr = penaltyVal === 0 ? '0' : `-${penaltyVal}`;

  summaryEl.textContent = t('settingsSummary', timeStr, roundsStr, passStr, penaltyStr);
}

function setTabuPenaltyValue(newVal: number, triggerFeedback = false): void {
  const el = document.getElementById('input-tabu-penalty') as HTMLInputElement | null;
  const badge = document.getElementById('tabu-penalty-val');
  if (!el) return;

  const clamped = Math.max(0, Math.min(10, Number.isNaN(newVal) ? 1 : Math.round(newVal)));
  el.value = String(clamped);

  if (badge) {
    badge.textContent = t('penaltyValueText', clamped);
  }
  updateSettingsSummary();

  if (triggerFeedback) {
    soundManager.playUiTick();
    void haptics.trigger('tick');
  }
}

function setGameSettingsExpanded(expanded: boolean): void {
  const card = document.getElementById('setup-game-settings-card');
  const trigger = document.getElementById('btn-toggle-game-settings');
  const body = document.getElementById('game-settings-body');

  card?.classList.toggle('is-open', expanded);
  trigger?.setAttribute('aria-expanded', String(expanded));
  if (body) {
    body.setAttribute('aria-hidden', String(!expanded));
    body.toggleAttribute('inert', !expanded);
  }
}

export function loadSetupFormFromStorage(lang: Language): void {
  const saved = loadSavedSettings(lang);

  const t1Input = document.getElementById('team1-name') as HTMLInputElement | null;
  const t2Input = document.getElementById('team2-name') as HTMLInputElement | null;
  const inputTime = document.getElementById('input-time') as HTMLInputElement | null;
  const inputRounds = document.getElementById('input-rounds') as HTMLInputElement | null;
  const inputPass = document.getElementById('input-pass-limit') as HTMLInputElement | null;

  if (t1Input) t1Input.value = saved.team1;
  if (t2Input) t2Input.value = saved.team2;
  if (inputTime) inputTime.value = String(saved.timeSliderValue);
  if (inputRounds) inputRounds.value = String(saved.roundsSliderValue);
  if (inputPass) inputPass.value = String(saved.passSliderValue);
  setTabuPenaltyValue(saved.tabuPenalty, false);
  updateSettingsSummary();
}

function persistSetupForm(): void {
  const t1Input = document.getElementById('team1-name') as HTMLInputElement | null;
  const t2Input = document.getElementById('team2-name') as HTMLInputElement | null;
  const inputTime = document.getElementById('input-time') as HTMLInputElement | null;
  const inputRounds = document.getElementById('input-rounds') as HTMLInputElement | null;
  const inputPass = document.getElementById('input-pass-limit') as HTMLInputElement | null;

  const timeVal = parseInt(inputTime?.value ?? '60', 10);
  const roundsVal = parseInt(inputRounds?.value ?? '3', 10);
  const passVal = parseInt(inputPass?.value ?? '3', 10);

  saveSettings({
    team1: (t1Input?.value ?? '').trim(),
    team2: (t2Input?.value ?? '').trim(),
    time: timeVal >= 135 ? 'infinity' : timeVal,
    rounds: roundsVal >= 21 ? 'infinity' : roundsVal,
    tabuPenalty: getTabuPenaltyValue(),
    passLimit: passVal >= 11 ? 'infinity' : passVal,
  });
}

export function updateDeckCountUI(remaining: number): void {
  const el = document.getElementById('deck-remaining-count');
  if (el) {
    el.textContent = String(remaining);
  }
}

export function applySetupLanguage(): void {
  const isTr = gameState.currentLanguage === 'tr';

  const btnTr = document.getElementById('btn-lang-tr');
  const btnEn = document.getElementById('btn-lang-en');
  if (btnTr) {
    btnTr.classList.toggle('active', isTr);
    btnTr.setAttribute('aria-pressed', String(isTr));
  }
  if (btnEn) {
    btnEn.classList.toggle('active', !isTr);
    btnEn.setAttribute('aria-pressed', String(!isTr));
  }

  const textMap: Record<string, string> = {
    'splash-title': t('appTitle'),
    'app-title-logo': t('appTitle'),
    'lbl-teams-title': t('teamsSectionTitle'),
    'lbl-game-settings': t('gameSettings'),
    'lbl-team1': t('team1Label'),
    'lbl-team2': t('team2Label'),
    'lbl-turn-time': t('turnDurationLabel'),
    'lbl-total-rounds': t('totalRoundsLabel'),
    'lbl-tabu-penalty': t('forbiddenPenaltyLabel'),
    'lbl-pass-limit': t('passLimitLabel'),
    'lbl-remaining-cards': `${t('remainingCards')}:`,
    'btn-reset-deck-text': t('resetDeckBtn'),
    'btn-start-game-text': t('startGameBtn'),
    'lbl-sound-toggle': t('soundEffectsLabel'),
    'lbl-haptics-toggle': t('hapticsLabel'),
  };

  Object.entries(textMap).forEach(([id, text]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  });

  const tooltipMap: Record<string, string> = {
    'btn-penalty-minus': t('tooltipPenaltyMinus'),
    'btn-penalty-plus': t('tooltipPenaltyPlus'),
    'lbl-toggle-sound-setup': t('tooltipSoundSetup'),
    'lbl-toggle-haptics-setup': t('tooltipHapticsSetup'),
    'btn-reset-deck': t('tooltipResetDeck'),
  };

  Object.entries(tooltipMap).forEach(([id, title]) => {
    const el = document.getElementById(id);
    if (el) el.title = title;
  });

  // Update slider badges and fills
  const inputTime = document.getElementById('input-time') as HTMLInputElement | null;
  const inputRounds = document.getElementById('input-rounds') as HTMLInputElement | null;
  const inputPass = document.getElementById('input-pass-limit') as HTMLInputElement | null;

  if (inputTime) {
    const val = parseInt(inputTime.value, 10);
    const badge = document.getElementById('time-val');
    if (badge) badge.textContent = val >= 135 ? t('infinite') : `${val} ${t('secondsUnit')}`;
    updateSliderTrackFill(inputTime);
  }

  if (inputRounds) {
    const val = parseInt(inputRounds.value, 10);
    const badge = document.getElementById('rounds-val');
    if (badge) badge.textContent = val >= 21 ? t('infinite') : `${val} ${t('roundsUnit')}`;
    updateSliderTrackFill(inputRounds);
  }

  if (inputPass) {
    const val = parseInt(inputPass.value, 10);
    const badge = document.getElementById('pass-limit-val');
    if (badge) badge.textContent = val >= 11 ? t('infinite') : `${val} ${t('passUnit')}`;
    updateSliderTrackFill(inputPass);
  }

  const penaltyBadge = document.getElementById('tabu-penalty-val');
  if (penaltyBadge) {
    penaltyBadge.textContent = t('penaltyValueText', getTabuPenaltyValue());
  }

  updateSettingsSummary();

  // Update default team names while preserving custom user names
  const t1Input = document.getElementById('team1-name') as HTMLInputElement | null;
  const t2Input = document.getElementById('team2-name') as HTMLInputElement | null;

  if (t1Input) {
    t1Input.placeholder = t('team1Placeholder');
    if (isDefaultTeamName(t1Input.value, 0)) {
      t1Input.value = t('team1Default');
    }
  }
  if (t2Input) {
    t2Input.placeholder = t('team2Placeholder');
    if (isDefaultTeamName(t2Input.value, 1)) {
      t2Input.value = t('team2Default');
    }
  }
}

export function initSetupScreen(callbacks: SetupScreenCallbacks): void {
  const btnTr = document.getElementById('btn-lang-tr');
  const btnEn = document.getElementById('btn-lang-en');
  const t1Input = document.getElementById('team1-name') as HTMLInputElement | null;
  const t2Input = document.getElementById('team2-name') as HTMLInputElement | null;
  const btnToggleSettings = document.getElementById('btn-toggle-game-settings');
  const inputTime = document.getElementById('input-time') as HTMLInputElement | null;
  const timeValEl = document.getElementById('time-val');
  const inputRounds = document.getElementById('input-rounds') as HTMLInputElement | null;
  const roundsValEl = document.getElementById('rounds-val');
  const inputPass = document.getElementById('input-pass-limit') as HTMLInputElement | null;
  const passValEl = document.getElementById('pass-limit-val');
  const inputPenalty = document.getElementById('input-tabu-penalty') as HTMLInputElement | null;
  const penaltyValEl = document.getElementById('tabu-penalty-val');
  const btnPenaltyMinus = document.getElementById('btn-penalty-minus');
  const btnPenaltyPlus = document.getElementById('btn-penalty-plus');
  const btnResetDeck = document.getElementById('btn-reset-deck');
  const btnResetDeckText = document.getElementById('btn-reset-deck-text');
  const btnStartGame = document.getElementById('btn-start-game');
  const soundSwitch = document.getElementById('toggle-sound-setup') as HTMLInputElement | null;
  const hapticsSwitch = document.getElementById('toggle-haptics-setup') as HTMLInputElement | null;

  // Always start with Game Settings collapsed on page load
  setGameSettingsExpanded(false);

  btnToggleSettings?.addEventListener('click', () => {
    const currentlyExpanded = btnToggleSettings.getAttribute('aria-expanded') === 'true';
    setGameSettingsExpanded(!currentlyExpanded);
    soundManager.playUiTick();
    void haptics.trigger('tick');
  });

  // Persist custom team names immediately on edit so reload preserves them
  const onTeamNameEdit = (): void => {
    persistSetupForm();
  };
  t1Input?.addEventListener('input', onTeamNameEdit);
  t1Input?.addEventListener('change', onTeamNameEdit);
  t2Input?.addEventListener('input', onTeamNameEdit);
  t2Input?.addEventListener('change', onTeamNameEdit);

  // Language switcher
  btnTr?.addEventListener('click', () => {
    void callbacks.onLanguageChange('tr');
  });
  btnEn?.addEventListener('click', () => {
    void callbacks.onLanguageChange('en');
  });

  // Turn duration slider
  if (inputTime) {
    let lastVal = inputTime.value;
    inputTime.addEventListener('input', () => {
      const val = parseInt(inputTime.value, 10);
      if (timeValEl) {
        timeValEl.textContent = val >= 135 ? t('infinite') : `${val} ${t('secondsUnit')}`;
      }
      updateSliderTrackFill(inputTime);
      updateSettingsSummary();
      if (inputTime.value !== lastVal) {
        lastVal = inputTime.value;
        void haptics.trigger('tick');
      }
    });
  }

  // Total rounds slider
  if (inputRounds) {
    let lastVal = inputRounds.value;
    inputRounds.addEventListener('input', () => {
      const val = parseInt(inputRounds.value, 10);
      if (roundsValEl) {
        roundsValEl.textContent = val >= 21 ? t('infinite') : `${val} ${t('roundsUnit')}`;
      }
      updateSliderTrackFill(inputRounds);
      updateSettingsSummary();
      if (inputRounds.value !== lastVal) {
        lastVal = inputRounds.value;
        void haptics.trigger('tick');
      }
    });
  }

  // Pass limit slider
  if (inputPass) {
    let lastVal = inputPass.value;
    inputPass.addEventListener('input', () => {
      const val = parseInt(inputPass.value, 10);
      if (passValEl) {
        passValEl.textContent = val >= 11 ? t('infinite') : `${val} ${t('passUnit')}`;
      }
      updateSliderTrackFill(inputPass);
      updateSettingsSummary();
      if (inputPass.value !== lastVal) {
        lastVal = inputPass.value;
        void haptics.trigger('tick');
      }
    });
  }

  // Forbidden word penalty stepper
  btnPenaltyMinus?.addEventListener('click', () => {
    setTabuPenaltyValue(getTabuPenaltyValue() - 1, true);
  });

  btnPenaltyPlus?.addEventListener('click', () => {
    setTabuPenaltyValue(getTabuPenaltyValue() + 1, true);
  });

  if (inputPenalty) {
    inputPenalty.addEventListener('input', () => {
      const cleaned = inputPenalty.value.replace(/[^0-9]/g, '');
      if (cleaned !== '') {
        const clamped = Math.max(0, Math.min(10, parseInt(cleaned, 10)));
        inputPenalty.value = String(clamped);
        if (penaltyValEl) {
          penaltyValEl.textContent = t('penaltyValueText', clamped);
        }
        updateSettingsSummary();
      }
    });

    inputPenalty.addEventListener('blur', () => {
      const num = parseInt(inputPenalty.value, 10);
      setTabuPenaltyValue(Number.isNaN(num) ? 1 : num, false);
    });
  }

  // Audio & Haptics switches synced with central preferences store
  const syncSetupSwitches = (): void => {
    if (soundSwitch) soundSwitch.checked = preferences.getSound();
    if (hapticsSwitch) hapticsSwitch.checked = preferences.getHaptics();
  };
  syncSetupSwitches();
  preferences.subscribe(syncSetupSwitches);

  soundSwitch?.addEventListener('change', () => {
    preferences.setSound(soundSwitch.checked);
    if (soundSwitch.checked) {
      soundManager.init();
      soundManager.playUiTick();
    }
  });

  hapticsSwitch?.addEventListener('change', () => {
    preferences.setHaptics(hapticsSwitch.checked);
    if (hapticsSwitch.checked) {
      void haptics.trigger('pass');
    }
  });

  // Reset deck button
  btnResetDeck?.addEventListener('click', () => {
    soundManager.playUiTick();
    void haptics.trigger('pass');
    initDeckPool(true);

    if (btnResetDeckText) {
      btnResetDeckText.textContent = t('deckResetSuccess');
    }
    btnResetDeck.classList.add('is-reset-done');

    if (resetDeckTimer !== null) {
      window.clearTimeout(resetDeckTimer);
    }
    resetDeckTimer = window.setTimeout(() => {
      if (btnResetDeckText) {
        btnResetDeckText.textContent = t('resetDeckBtn');
      }
      btnResetDeck.classList.remove('is-reset-done');
      resetDeckTimer = null;
    }, 1200);
  });

  // Start Game CTA
  btnStartGame?.addEventListener('click', () => {
    soundManager.init();
    soundManager.playUiTick();
    void haptics.trigger('pass');

    persistSetupForm();

    const team1 = (t1Input?.value ?? '').trim() || t('team1Default');
    const team2 = (t2Input?.value ?? '').trim() || t('team2Default');

    gameState.teams[0].name = team1;
    gameState.teams[0].score = 0;
    gameState.teams[1].name = team2;
    gameState.teams[1].score = 0;

    const timeRaw = parseInt(inputTime?.value ?? '60', 10);
    const roundsRaw = parseInt(inputRounds?.value ?? '3', 10);
    const passRaw = parseInt(inputPass?.value ?? '3', 10);

    gameState.turnDuration = timeRaw >= 135 ? Infinity : timeRaw;
    gameState.totalRounds = roundsRaw >= 21 ? Infinity : roundsRaw;
    gameState.tabuPenalty = getTabuPenaltyValue();
    gameState.passLimit = passRaw >= 11 ? Infinity : passRaw;

    gameState.currentRound = 1;
    gameState.currentTeamIndex = 0;

    if (gameState.availableCards.length === 0) {
      initDeckPool(false);
    }

    callbacks.onStartGame();
  });
}
