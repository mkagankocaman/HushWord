import {
  PLAYERS_PER_TEAM_MAX,
  TEAM_COUNT_MAX,
  TEAM_COUNT_MIN,
  type Language,
  type SavedTeamConfig,
} from '../../types';
import { soundManager } from '../../audio/SoundManager';
import { initDeckPool } from '../../deck/deckManager';
import { computeMatchTurnSummary } from '../../game/scoring';
import {
  computeTeamSplitCounts,
  distributePlayersRandomly,
  parsePlayerNamesInput,
} from '../../game/teamShuffler';
import { isDefaultTeamName, t } from '../../i18n';
import { haptics } from '../../platform/haptics';
import { createTeam, gameState } from '../../state/gameState';
import { preferences } from '../../state/preferences';
import { loadSavedSettings, sanitizePlayerNames, saveSettings } from '../../state/storage';
import {
  type CompositorAnimHandle,
  formatTransform,
  runFade,
  runSpring,
  runWaapi,
} from '../card/compositorAnim';
import { createIcon } from '../icons';
import { prefersReducedMotion } from '../motionPrefs';

export interface SetupScreenCallbacks {
  onLanguageChange: (lang: Language) => Promise<void>;
  onStartGame: () => void;
}

const SETUP_SAVE_DEBOUNCE_MS = 150;

let resetDeckTimer: number | null = null;
let setupSaveTimer: ReturnType<typeof setTimeout> | null = null;
let setupScrollFadeRafId: number | null = null;
let teamCount = TEAM_COUNT_MIN;
let teamConfigs: SavedTeamConfig[] = [];
const expandedTeamIndices = new Set<number>();
let setupResizeObserver: ResizeObserver | null = null;
let shufflerModalOpen = false;
let activeShufflerModalAnim: CompositorAnimHandle | null = null;
let activeShufflerSheetAnim: CompositorAnimHandle | null = null;
let guideModalOpen = false;
let activeGuideModalAnim: CompositorAnimHandle | null = null;
let activeGuideSheetAnim: CompositorAnimHandle | null = null;

function stopGuideModalAnimations(): void {
  activeGuideModalAnim?.stop();
  activeGuideModalAnim = null;
  activeGuideSheetAnim?.stop();
  activeGuideSheetAnim = null;
}

function openGuideModal(): void {
  const modal = document.getElementById('guide-modal');
  const sheet = document.getElementById('guide-modal-sheet');
  if (!modal) return;

  guideModalOpen = true;
  stopGuideModalAnimations();
  modal.classList.remove('hidden');

  if (prefersReducedMotion()) {
    modal.style.opacity = '1';
    if (sheet) {
      sheet.style.opacity = '1';
      sheet.style.transform = 'none';
    }
    return;
  }

  activeGuideModalAnim = runFade(modal, 0, 1, 180, 'ease-out');
  if (sheet) {
    activeGuideSheetAnim = runSpring(
      sheet,
      { x: 0, y: 10, rot: 0, scale: 0.96, opacity: 0 },
      { x: 0, y: 0, rot: 0, scale: 1, opacity: 1 },
      { stiffness: 380, damping: 30 },
    );
  }
}

export function closeGuideModal(immediate = false): void {
  const modal = document.getElementById('guide-modal');
  const sheet = document.getElementById('guide-modal-sheet');
  if (!modal) {
    guideModalOpen = false;
    return;
  }
  if (!guideModalOpen && modal.classList.contains('hidden')) return;
  guideModalOpen = false;
  stopGuideModalAnimations();

  if (immediate || prefersReducedMotion()) {
    modal.classList.add('hidden');
    return;
  }

  const fadeHandle = runFade(modal, 1, 0, 150, 'ease-in');
  activeGuideModalAnim = fadeHandle;

  if (sheet) {
    activeGuideSheetAnim = runWaapi(
      sheet,
      [
        { transform: formatTransform({ x: 0, y: 0, rot: 0, scale: 1 }), opacity: 1 },
        { transform: formatTransform({ x: 0, y: 0, rot: 0, scale: 0.97 }), opacity: 0 },
      ],
      { duration: 150, easing: 'ease-in', fill: 'forwards' },
    );
  }

  void fadeHandle.finished.then(() => {
    if (!guideModalOpen && activeGuideModalAnim === fadeHandle) {
      stopGuideModalAnimations();
      modal.classList.add('hidden');
    }
  });
}

export function isGuideModalOpen(): boolean {
  return guideModalOpen;
}

function stopShufflerModalAnimations(): void {
  activeShufflerModalAnim?.stop();
  activeShufflerModalAnim = null;
  activeShufflerSheetAnim?.stop();
  activeShufflerSheetAnim = null;
}

function updateShufflerPreview(): void {
  const input = document.getElementById('shuffler-names-input') as HTMLTextAreaElement | null;
  const previewBar = document.getElementById('shuffler-preview-bar');
  const applyBtn = document.getElementById('btn-shuffler-apply') as HTMLButtonElement | null;

  const maxPlayers = teamCount * PLAYERS_PER_TEAM_MAX;
  const names = parsePlayerNamesInput(input?.value ?? '', maxPlayers);

  if (previewBar) {
    if (names.length === 0) {
      previewBar.textContent = t('shufflerEmptyHint');
      previewBar.classList.add('is-empty');
    } else {
      const counts = computeTeamSplitCounts(names.length, teamCount);
      previewBar.textContent = t('shufflerPreviewSummary', names.length, teamCount, counts.join(' / '));
      previewBar.classList.remove('is-empty');
    }
  }

  if (applyBtn) {
    applyBtn.disabled = names.length === 0;
  }
}

function openShufflerModal(): void {
  const modal = document.getElementById('shuffler-modal');
  const sheet = document.getElementById('shuffler-modal-sheet');
  const namesInput = document.getElementById('shuffler-names-input') as HTMLTextAreaElement | null;
  if (!modal) return;

  ensureTeamConfigSlots();
  const existingNames: string[] = [];
  for (let i = 0; i < teamCount; i++) {
    for (const rawName of teamConfigs[i].players) {
      const trimmed = rawName.trim();
      if (trimmed) existingNames.push(trimmed);
    }
  }
  if (namesInput) {
    namesInput.value = existingNames.join('\n');
  }

  shufflerModalOpen = true;
  updateShufflerPreview();

  stopShufflerModalAnimations();
  modal.classList.remove('hidden');

  if (namesInput && typeof namesInput.focus === 'function') {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => namesInput.focus());
    } else {
      namesInput.focus();
    }
  }

  if (prefersReducedMotion()) {
    modal.style.opacity = '1';
    if (sheet) {
      sheet.style.opacity = '1';
      sheet.style.transform = 'none';
    }
    return;
  }

  activeShufflerModalAnim = runFade(modal, 0, 1, 180, 'ease-out');
  if (sheet) {
    activeShufflerSheetAnim = runSpring(
      sheet,
      { x: 0, y: 10, rot: 0, scale: 0.96, opacity: 0 },
      { x: 0, y: 0, rot: 0, scale: 1, opacity: 1 },
      { stiffness: 380, damping: 30 },
    );
  }
}

export function closeShufflerModal(immediate = false): void {
  const modal = document.getElementById('shuffler-modal');
  const sheet = document.getElementById('shuffler-modal-sheet');
  if (!modal) {
    shufflerModalOpen = false;
    return;
  }
  if (!shufflerModalOpen && modal.classList.contains('hidden')) return;
  shufflerModalOpen = false;
  stopShufflerModalAnimations();

  if (immediate || prefersReducedMotion()) {
    modal.classList.add('hidden');
    return;
  }

  const fadeHandle = runFade(modal, 1, 0, 150, 'ease-in');
  activeShufflerModalAnim = fadeHandle;

  if (sheet) {
    activeShufflerSheetAnim = runWaapi(
      sheet,
      [
        { transform: formatTransform({ x: 0, y: 0, rot: 0, scale: 1 }), opacity: 1 },
        { transform: formatTransform({ x: 0, y: 0, rot: 0, scale: 0.97 }), opacity: 0 },
      ],
      { duration: 150, easing: 'ease-in', fill: 'forwards' },
    );
  }

  void fadeHandle.finished.then(() => {
    if (!shufflerModalOpen && activeShufflerModalAnim === fadeHandle) {
      stopShufflerModalAnimations();
      modal.classList.add('hidden');
    }
  });
}

export function isShufflerModalOpen(): boolean {
  return shufflerModalOpen;
}

function ensureTeamConfigSlots(): void {
  while (teamConfigs.length < TEAM_COUNT_MAX) {
    const idx = teamConfigs.length;
    teamConfigs.push({
      name: t('teamDefaultName', idx + 1),
      players: [],
    });
  }
}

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

function updateRoundsPlayerHint(): void {
  const hintEl = document.getElementById('rounds-player-hint');
  if (!hintEl) return;

  ensureTeamConfigSlots();
  const inputRounds = document.getElementById('input-rounds') as HTMLInputElement | null;
  const roundsRaw = parseInt(inputRounds?.value ?? '3', 10);
  const totalRounds = roundsRaw >= 21 ? Infinity : roundsRaw;

  const activePlayerCounts = teamConfigs
    .slice(0, teamCount)
    .map((cfg) => getFilledPlayerCount(cfg.players));

  const summary = computeMatchTurnSummary(teamCount, activePlayerCounts, totalRounds);
  if (!summary.hasPlayers || !Number.isFinite(summary.totalTurns)) {
    hintEl.textContent = '';
    hintEl.classList.add('hidden');
    return;
  }

  hintEl.textContent =
    summary.minPerPlayer === summary.maxPerPlayer
      ? t('roundsPerPlayerExact', summary.totalTurns, summary.minPerPlayer)
      : t('roundsPerPlayerRange', summary.totalTurns, summary.minPerPlayer, summary.maxPerPlayer);
  hintEl.classList.remove('hidden');
}

function updateSetupScrollFade(): void {
  const wrap = document.getElementById('setup-scroll-wrap');
  const panel = document.getElementById('setup-form-panel');
  if (!wrap || !panel) return;

  const hasOverflow = panel.scrollHeight > panel.clientHeight + 2;
  const hasMoreBelow = hasOverflow && panel.scrollTop + panel.clientHeight < panel.scrollHeight - 4;
  wrap.classList.toggle('has-more-below', hasMoreBelow);
}

/** Coalesces multiple scroll/resize/observer triggers into one layout read per frame. */
function scheduleSetupScrollFade(): void {
  if (setupScrollFadeRafId !== null) return;
  setupScrollFadeRafId = window.requestAnimationFrame(() => {
    setupScrollFadeRafId = null;
    updateSetupScrollFade();
  });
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
  updateRoundsPlayerHint();
  scheduleSetupScrollFade();
}

function persistSetupForm(): void {
  ensureTeamConfigSlots();
  const inputTime = document.getElementById('input-time') as HTMLInputElement | null;
  const inputRounds = document.getElementById('input-rounds') as HTMLInputElement | null;
  const inputPass = document.getElementById('input-pass-limit') as HTMLInputElement | null;

  const timeVal = parseInt(inputTime?.value ?? '60', 10);
  const roundsVal = parseInt(inputRounds?.value ?? '3', 10);
  const passVal = parseInt(inputPass?.value ?? '3', 10);

  saveSettings({
    teamCount,
    teams: teamConfigs.slice(0, TEAM_COUNT_MAX).map((cfg) => ({
      name: cfg.name.trim().slice(0, 20),
      players: sanitizePlayerNames(cfg.players),
    })),
    time: timeVal >= 135 ? 'infinity' : timeVal,
    rounds: roundsVal >= 21 ? 'infinity' : roundsVal,
    tabuPenalty: getTabuPenaltyValue(),
    passLimit: passVal >= 11 ? 'infinity' : passVal,
  });
}

function schedulePersistSetupForm(): void {
  if (setupSaveTimer !== null) {
    clearTimeout(setupSaveTimer);
  }
  setupSaveTimer = setTimeout(() => {
    setupSaveTimer = null;
    persistSetupForm();
  }, SETUP_SAVE_DEBOUNCE_MS);
}

/** Immediately flushes any pending debounced setup form write (or forces a save when `force` is set). */
export function flushSetupFormSave(force = false): void {
  if (!force && setupSaveTimer === null) return;
  if (setupSaveTimer !== null) {
    clearTimeout(setupSaveTimer);
    setupSaveTimer = null;
  }
  persistSetupForm();
}

function syncTeamCountButtons(): void {
  const buttons = document.querySelectorAll<HTMLButtonElement>('.btn-team-count');
  buttons.forEach((btn) => {
    const count = parseInt(btn.dataset.teamCount ?? '2', 10);
    const active = count === teamCount;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function getFilledPlayerCount(players: readonly string[]): number {
  let count = 0;
  for (const name of players) {
    if (name.trim()) count++;
  }
  return count;
}

function formatPlayersBadge(count: number): string {
  return count > 0 ? t('playersBadge', count) : '0';
}

function renderTeamCards(focusTarget?: { teamIdx: number; playerIdx: number }): void {
  ensureTeamConfigSlots();
  const listEl = document.getElementById('team-cards-list');
  if (!listEl) return;
  listEl.textContent = '';

  for (let i = 0; i < teamCount; i++) {
    const cfg = teamConfigs[i];
    const isOpen = expandedTeamIndices.has(i);
    const bodyId = `team-card-body-${i}`;

    const card = document.createElement('div');
    card.className = `team-card${isOpen ? ' is-open' : ''}`;
    card.dataset.team = String(i);

    const header = document.createElement('div');
    header.className = 'team-card-header';

    const dot = document.createElement('span');
    dot.className = 'team-dot team-dot-scoped';

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.id = `team-name-${i}`;
    nameInput.className = 'team-name-input';
    nameInput.maxLength = 20;
    nameInput.autocomplete = 'off';
    nameInput.value = cfg.name;
    nameInput.placeholder = t('teamNamePlaceholder', i + 1);
    nameInput.setAttribute('aria-label', t('teamNamePlaceholder', i + 1));

    nameInput.addEventListener('click', (e) => e.stopPropagation());
    nameInput.addEventListener('input', () => {
      cfg.name = nameInput.value;
      schedulePersistSetupForm();
    });
    nameInput.addEventListener('change', () => {
      cfg.name = nameInput.value.trim().slice(0, 20);
      flushSetupFormSave(true);
    });

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'team-card-toggle';
    toggleBtn.setAttribute('aria-expanded', String(isOpen));
    toggleBtn.setAttribute('aria-controls', bodyId);

    const badge = document.createElement('span');
    badge.className = 'team-players-badge';
    badge.textContent = formatPlayersBadge(getFilledPlayerCount(cfg.players));

    const chevron = document.createElement('span');
    chevron.className = 'team-card-chevron';
    chevron.appendChild(createIcon('chevronDown'));

    toggleBtn.appendChild(badge);
    toggleBtn.appendChild(chevron);

    header.appendChild(dot);
    header.appendChild(nameInput);
    header.appendChild(toggleBtn);

    const body = document.createElement('div');
    body.id = bodyId;
    body.className = 'team-card-body';
    body.setAttribute('aria-hidden', String(!isOpen));
    body.toggleAttribute('inert', !isOpen);

    const clip = document.createElement('div');
    clip.className = 'team-card-clip';

    const inner = document.createElement('div');
    inner.className = 'team-card-inner';

    const playersList = document.createElement('div');
    playersList.className = 'team-players-list';

    const syncTeamCardState = (): void => {
      badge.textContent = formatPlayersBadge(getFilledPlayerCount(cfg.players));
      addBtn.disabled = cfg.players.length >= PLAYERS_PER_TEAM_MAX;
      updateRoundsPlayerHint();
    };

    const appendPlayerRow = (pIdx: number, animateIn = false): HTMLInputElement => {
      const row = document.createElement('div');
      row.className = 'player-row';

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'player-name-input';
      input.maxLength = 16;
      input.autocomplete = 'off';
      input.value = cfg.players[pIdx] ?? '';
      input.placeholder = t('playerPlaceholder', pIdx + 1);
      input.setAttribute('aria-label', t('playerPlaceholder', pIdx + 1));

      input.addEventListener('input', () => {
        const currentIdx = Array.from(playersList.children).indexOf(row);
        if (currentIdx >= 0) {
          cfg.players[currentIdx] = input.value;
          syncTeamCardState();
          schedulePersistSetupForm();
        }
      });

      input.addEventListener('keydown', (event: KeyboardEvent) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        const rows = Array.from(playersList.children);
        const currentIdx = rows.indexOf(row);
        const nextRow = rows[currentIdx + 1];
        if (nextRow) {
          const nextInput = nextRow.querySelector<HTMLInputElement>('.player-name-input');
          nextInput?.focus();
          return;
        }
        if (cfg.players.length < PLAYERS_PER_TEAM_MAX) {
          cfg.players.push('');
          const created = appendPlayerRow(cfg.players.length - 1, true);
          syncTeamCardState();
          created.focus();
          scheduleSetupScrollFade();
        }
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'btn-remove-player';
      removeBtn.title = t('removePlayerLabel');
      removeBtn.setAttribute('aria-label', t('removePlayerLabel'));
      removeBtn.appendChild(createIcon('trash2'));

      removeBtn.addEventListener('click', () => {
        const currentIdx = Array.from(playersList.children).indexOf(row);
        if (currentIdx < 0) return;
        cfg.players.splice(currentIdx, 1);
        row.remove();
        // Surgically re-index remaining rows instead of rebuilding all team cards.
        const remainingInputs = playersList.querySelectorAll<HTMLInputElement>('.player-name-input');
        remainingInputs.forEach((playerInput, idx) => {
          const label = t('playerPlaceholder', idx + 1);
          playerInput.placeholder = label;
          playerInput.setAttribute('aria-label', label);
        });
        syncTeamCardState();
        soundManager.playUiTick();
        void haptics.trigger('tick');
        flushSetupFormSave(true);
        scheduleSetupScrollFade();
      });

      row.appendChild(input);
      row.appendChild(removeBtn);
      playersList.appendChild(row);

      if (animateIn && !prefersReducedMotion()) {
        runWaapi(
          row,
          [
            { opacity: 0, transform: 'translate3d(0, -4px, 0)' },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' },
          ],
          { duration: 160, easing: 'ease-out', fill: 'none' },
        );
      }

      return input;
    };

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'btn-add-player';
    addBtn.disabled = cfg.players.length >= PLAYERS_PER_TEAM_MAX;
    addBtn.appendChild(createIcon('userPlus'));
    const addLabel = document.createElement('span');
    addLabel.textContent = t('addPlayerBtn');
    addBtn.appendChild(addLabel);

    cfg.players.forEach((_, pIdx) => {
      const input = appendPlayerRow(pIdx, false);
      if (focusTarget && focusTarget.teamIdx === i && focusTarget.playerIdx === pIdx) {
        window.requestAnimationFrame(() => input.focus());
      }
    });

    addBtn.addEventListener('click', () => {
      if (cfg.players.length >= PLAYERS_PER_TEAM_MAX) return;
      cfg.players.push('');
      soundManager.playUiTick();
      void haptics.trigger('tick');
      const created = appendPlayerRow(cfg.players.length - 1, true);
      syncTeamCardState();
      created.focus();
      scheduleSetupScrollFade();
    });

    toggleBtn.addEventListener('click', () => {
      const nextOpen = !expandedTeamIndices.has(i);
      if (nextOpen) {
        expandedTeamIndices.add(i);
      } else {
        expandedTeamIndices.delete(i);
      }
      card.classList.toggle('is-open', nextOpen);
      toggleBtn.setAttribute('aria-expanded', String(nextOpen));
      body.setAttribute('aria-hidden', String(!nextOpen));
      body.toggleAttribute('inert', !nextOpen);
      soundManager.playUiTick();
      void haptics.trigger('tick');
      scheduleSetupScrollFade();
    });

    inner.appendChild(playersList);
    inner.appendChild(addBtn);
    clip.appendChild(inner);
    body.appendChild(clip);

    card.appendChild(header);
    card.appendChild(body);
    listEl.appendChild(card);
  }

  updateRoundsPlayerHint();
  scheduleSetupScrollFade();
}

export function loadSetupFormFromStorage(lang: Language): void {
  const saved = loadSavedSettings(lang);

  teamCount = Math.max(TEAM_COUNT_MIN, Math.min(TEAM_COUNT_MAX, saved.teamCount));
  teamConfigs = saved.teams.map((entry) => ({
    name: entry.name,
    players: [...entry.players],
  }));
  ensureTeamConfigSlots();
  expandedTeamIndices.clear();

  const inputTime = document.getElementById('input-time') as HTMLInputElement | null;
  const inputRounds = document.getElementById('input-rounds') as HTMLInputElement | null;
  const inputPass = document.getElementById('input-pass-limit') as HTMLInputElement | null;

  if (inputTime) inputTime.value = String(saved.timeSliderValue);
  if (inputRounds) inputRounds.value = String(saved.roundsSliderValue);
  if (inputPass) inputPass.value = String(saved.passSliderValue);
  setTabuPenaltyValue(saved.tabuPenalty, false);

  const btnShufflerClose = document.getElementById('btn-shuffler-close');
  if (btnShufflerClose) {
    btnShufflerClose.setAttribute('aria-label', t('reviewCancelBtn'));
  }

  const shufflerInput = document.getElementById('shuffler-names-input') as HTMLTextAreaElement | null;
  if (shufflerInput) {
    shufflerInput.placeholder = t('shufflerInputPlaceholder');
  }

  syncTeamCountButtons();
  renderTeamCards();
  updateSettingsSummary();
  updateRoundsPlayerHint();
  if (shufflerModalOpen) {
    updateShufflerPreview();
  }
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
    'lbl-team-count': t('teamCountLabel'),
    'lbl-game-settings': t('gameSettings'),
    'lbl-turn-time': t('turnDurationLabel'),
    'lbl-total-rounds': t('totalRoundsLabel'),
    'lbl-tabu-penalty': t('forbiddenPenaltyLabel'),
    'lbl-pass-limit': t('passLimitLabel'),
    'lbl-remaining-cards': `${t('remainingCards')}:`,
    'btn-reset-deck-text': t('resetDeckBtn'),
    'btn-start-game-text': t('startGameBtn'),
    'lbl-sound-toggle': t('soundEffectsLabel'),
    'lbl-haptics-toggle': t('hapticsLabel'),
    'btn-open-shuffler-text': t('shuffleTeamsBtn'),
    'shuffler-modal-title': t('shufflerModalTitle'),
    'lbl-shuffler-input': t('shufflerInputLabel'),
    'btn-shuffler-cancel': t('reviewCancelBtn'),
    'btn-shuffler-apply': t('shufflerApplyBtn'),
    'guide-modal-title': t('guideModalTitle'),
    'guide-gestures-heading': t('guideGesturesHeading'),
    'guide-gesture-correct-text': t('guideGestureCorrect'),
    'guide-gesture-forbidden-text': t('guideGestureForbidden'),
    'guide-gesture-pass-text': t('guideGesturePass'),
    'guide-rules-heading': t('guideRulesHeading'),
    'guide-rule-1': t('guideRule1'),
    'guide-rule-2': t('guideRule2'),
    'guide-rule-3': t('guideRule3'),
    'btn-guide-done': t('guideDoneBtn'),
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
    'btn-open-guide': t('guideBtnTooltip'),
  };

  Object.entries(tooltipMap).forEach(([id, title]) => {
    const el = document.getElementById(id);
    if (el) el.title = title;
  });

  const btnOpenGuide = document.getElementById('btn-open-guide');
  if (btnOpenGuide) {
    btnOpenGuide.setAttribute('aria-label', t('guideBtnTooltip'));
  }

  const btnGuideClose = document.getElementById('btn-guide-close');
  if (btnGuideClose) {
    btnGuideClose.setAttribute('aria-label', t('reviewCancelBtn'));
  }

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

  // Re-apply default team names cleanly on language switch without overwriting custom names
  ensureTeamConfigSlots();
  for (let i = 0; i < TEAM_COUNT_MAX; i++) {
    if (isDefaultTeamName(teamConfigs[i].name, i)) {
      teamConfigs[i].name = t('teamDefaultName', i + 1);
    }
  }

  const btnShufflerClose = document.getElementById('btn-shuffler-close');
  if (btnShufflerClose) {
    btnShufflerClose.setAttribute('aria-label', t('reviewCancelBtn'));
  }

  const shufflerInput = document.getElementById('shuffler-names-input') as HTMLTextAreaElement | null;
  if (shufflerInput) {
    shufflerInput.placeholder = t('shufflerInputPlaceholder');
  }

  syncTeamCountButtons();
  renderTeamCards();
  updateSettingsSummary();
  updateRoundsPlayerHint();
  if (shufflerModalOpen) {
    updateShufflerPreview();
  }
}

export function initSetupScreen(callbacks: SetupScreenCallbacks): void {
  const btnTr = document.getElementById('btn-lang-tr');
  const btnEn = document.getElementById('btn-lang-en');
  const teamCountGroup = document.getElementById('team-count-group');
  const btnToggleSettings = document.getElementById('btn-toggle-game-settings');
  const setupPanel = document.getElementById('setup-form-panel');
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
  const btnOpenShuffler = document.getElementById('btn-open-shuffler');
  const shufflerModal = document.getElementById('shuffler-modal');
  const btnShufflerClose = document.getElementById('btn-shuffler-close');
  const btnShufflerCancel = document.getElementById('btn-shuffler-cancel');
  const btnShufflerApply = document.getElementById('btn-shuffler-apply');
  const shufflerNamesInput = document.getElementById('shuffler-names-input') as HTMLTextAreaElement | null;
  const soundSwitch = document.getElementById('toggle-sound-setup') as HTMLInputElement | null;
  const hapticsSwitch = document.getElementById('toggle-haptics-setup') as HTMLInputElement | null;

  // Always start with Game Settings collapsed on page load
  setGameSettingsExpanded(false);

  // Track bottom scroll-fade hint without any scrollbar layout shift
  if (setupPanel) {
    setupPanel.addEventListener('scroll', scheduleSetupScrollFade, { passive: true });
    setupPanel.addEventListener('transitionend', scheduleSetupScrollFade);
    if (typeof ResizeObserver !== 'undefined') {
      setupResizeObserver?.disconnect();
      setupResizeObserver = new ResizeObserver(() => {
        scheduleSetupScrollFade();
      });
      setupResizeObserver.observe(setupPanel);
      Array.from(setupPanel.children).forEach((child) => {
        setupResizeObserver?.observe(child);
      });
    }
    window.addEventListener('resize', scheduleSetupScrollFade, { passive: true });
  }

  // Team count segmented selector (2 / 3 / 4)
  teamCountGroup?.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('.btn-team-count');
    if (!target) return;
    const nextCount = Math.max(
      TEAM_COUNT_MIN,
      Math.min(TEAM_COUNT_MAX, parseInt(target.dataset.teamCount ?? '2', 10)),
    );
    if (nextCount === teamCount) return;

    teamCount = nextCount;
    soundManager.playUiTick();
    void haptics.trigger('tick');
    syncTeamCountButtons();
    renderTeamCards();
    if (shufflerModalOpen) {
      updateShufflerPreview();
    }
    flushSetupFormSave(true);
  });

  // Random team shuffler modal
  btnOpenShuffler?.addEventListener('click', () => {
    soundManager.playUiTick();
    void haptics.trigger('tick');
    openShufflerModal();
  });

  // How to Play guide modal
  const btnOpenGuide = document.getElementById('btn-open-guide');
  const guideModal = document.getElementById('guide-modal');
  const btnGuideClose = document.getElementById('btn-guide-close');
  const btnGuideDone = document.getElementById('btn-guide-done');

  btnOpenGuide?.addEventListener('click', () => {
    soundManager.playUiTick();
    void haptics.trigger('tick');
    openGuideModal();
  });

  const dismissGuide = (): void => {
    soundManager.playUiTick();
    void haptics.trigger('tick');
    closeGuideModal(false);
  };

  btnGuideClose?.addEventListener('click', dismissGuide);
  btnGuideDone?.addEventListener('click', dismissGuide);

  guideModal?.addEventListener('click', (event) => {
    if (event.target === guideModal) {
      dismissGuide();
    }
  });

  window.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape' && guideModalOpen) {
      event.preventDefault();
      dismissGuide();
    }
  });

  const dismissShuffler = (): void => {
    soundManager.playUiTick();
    void haptics.trigger('tick');
    closeShufflerModal(false);
  };

  btnShufflerClose?.addEventListener('click', dismissShuffler);
  btnShufflerCancel?.addEventListener('click', dismissShuffler);

  shufflerModal?.addEventListener('click', (event) => {
    if (event.target === shufflerModal) {
      dismissShuffler();
    }
  });

  window.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape' && shufflerModalOpen) {
      event.preventDefault();
      dismissShuffler();
    }
  });

  shufflerNamesInput?.addEventListener('input', () => {
    updateShufflerPreview();
  });

  btnShufflerApply?.addEventListener('click', () => {
    const names = parsePlayerNamesInput(
      shufflerNamesInput?.value ?? '',
      teamCount * PLAYERS_PER_TEAM_MAX,
    );
    if (names.length === 0) return;

    ensureTeamConfigSlots();
    const distributed = distributePlayersRandomly(names, teamCount);
    for (let i = 0; i < teamCount; i++) {
      const assigned = distributed[i] ?? [];
      teamConfigs[i].players = assigned;
      if (assigned.length > 0) {
        expandedTeamIndices.add(i);
      } else {
        expandedTeamIndices.delete(i);
      }
    }

    renderTeamCards();
    updateRoundsPlayerHint();
    flushSetupFormSave(true);
    soundManager.playUiTick();
    void haptics.trigger('pass');
    closeShufflerModal(false);
  });

  btnToggleSettings?.addEventListener('click', () => {
    const currentlyExpanded = btnToggleSettings.getAttribute('aria-expanded') === 'true';
    setGameSettingsExpanded(!currentlyExpanded);
    soundManager.playUiTick();
    void haptics.trigger('tick');
  });

  // Language switcher
  btnTr?.addEventListener('click', () => {
    flushSetupFormSave();
    void callbacks.onLanguageChange('tr');
  });
  btnEn?.addEventListener('click', () => {
    flushSetupFormSave();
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
      updateRoundsPlayerHint();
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

    ensureTeamConfigSlots();
    flushSetupFormSave(true);

    gameState.teams = teamConfigs.slice(0, teamCount).map((cfg, idx) => {
      const name = cfg.name.trim().slice(0, 20) || t('teamDefaultName', idx + 1);
      return createTeam(name, sanitizePlayerNames(cfg.players));
    });

    const timeRaw = parseInt(inputTime?.value ?? '60', 10);
    const roundsRaw = parseInt(inputRounds?.value ?? '3', 10);
    const passRaw = parseInt(inputPass?.value ?? '3', 10);

    gameState.turnDuration = timeRaw >= 135 ? Infinity : timeRaw;
    gameState.totalRounds = roundsRaw >= 21 ? Infinity : roundsRaw;
    gameState.tabuPenalty = getTabuPenaltyValue();
    gameState.passLimit = passRaw >= 11 ? Infinity : passRaw;

    gameState.currentRound = 1;
    gameState.currentTeamIndex = 0;
    gameState.turnDescriberIdx = null;

    if (gameState.availableCards.length === 0) {
      initDeckPool(false);
    }

    callbacks.onStartGame();
  });
}
