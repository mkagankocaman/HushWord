import type { Team } from '../../types';
import { soundManager } from '../../audio/SoundManager';
import { findNextEligibleDescriberIdx, getEligibleDescriberIndices } from '../../game/scoring';
import { getCurrentDescriber, selectUpcomingDescriber } from '../../game/turn';
import { t } from '../../i18n';
import { haptics } from '../../platform/haptics';
import { gameState } from '../../state/gameState';
import { createIcon } from '../icons';

export interface ReadyScreenCallbacks {
  onStartTurn: () => void;
}

let isDescriberPickerOpen = false;

function setDescriberPickerOpen(open: boolean): void {
  const badge = document.getElementById('ready-describer-badge') as HTMLButtonElement | null;
  const menu = document.getElementById('describer-picker-menu');

  const canOpen = open && Boolean(badge && !badge.disabled && !badge.classList.contains('hidden'));
  isDescriberPickerOpen = canOpen;

  if (badge) {
    badge.setAttribute('aria-expanded', String(canOpen));
  }
  if (menu) {
    menu.classList.toggle('hidden', !canOpen);
  }
}

function renderDescriberPickerOptions(activeTeam: Team, eligible: number[]): void {
  const listEl = document.getElementById('describer-picker-list');
  if (!listEl) return;
  listEl.textContent = '';

  if (eligible.length < 2) return;

  const selectedIdx = findNextEligibleDescriberIdx(activeTeam, activeTeam.nextDescriberIdx);

  eligible.forEach((playerIdx) => {
    const player = activeTeam.players[playerIdx];
    if (!player) return;

    const isSelected = playerIdx === selectedIdx;
    const option = document.createElement('button');
    option.type = 'button';
    option.className = `describer-picker-option${isSelected ? ' is-selected' : ''}`;
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', String(isSelected));
    option.dataset.playerIdx = String(playerIdx);

    const nameSpan = document.createElement('span');
    nameSpan.className = 'truncate';
    nameSpan.textContent = player.name;
    option.appendChild(nameSpan);

    if (isSelected) {
      option.appendChild(createIcon('check'));
    }

    option.addEventListener('click', (event) => {
      event.stopPropagation();
      if (selectUpcomingDescriber(playerIdx)) {
        const describerText = document.getElementById('ready-describer-text');
        const nextDescriber = getCurrentDescriber();
        if (describerText && nextDescriber) {
          describerText.textContent = t('getReadyDescriber', nextDescriber.name);
        }
        renderDescriberPickerOptions(activeTeam, eligible);
        soundManager.playUiTick();
        void haptics.trigger('tick');
      }
      setDescriberPickerOpen(false);
    });

    listEl.appendChild(option);
  });
}

export function initReadyScreen(callbacks: ReadyScreenCallbacks): void {
  const btnStartTurn = document.getElementById('btn-start-turn') as HTMLButtonElement | null;
  const describerBadge = document.getElementById('ready-describer-badge') as HTMLButtonElement | null;

  describerBadge?.addEventListener('click', (event) => {
    event.stopPropagation();
    if (describerBadge.disabled) return;
    soundManager.playUiTick();
    void haptics.trigger('tick');
    setDescriberPickerOpen(!isDescriberPickerOpen);
  });

  if (typeof document.addEventListener === 'function') {
    document.addEventListener('click', (event) => {
      if (!isDescriberPickerOpen) return;
      const target = event.target as { closest?: (selector: string) => Element | null } | null;
      if (target?.closest?.('.ready-describer-wrap')) return;
      setDescriberPickerOpen(false);
    });
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('keydown', (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isDescriberPickerOpen) {
        event.preventDefault();
        setDescriberPickerOpen(false);
      }
    });
  }

  if (!btnStartTurn) return;

  btnStartTurn.addEventListener('click', () => {
    setDescriberPickerOpen(false);
    callbacks.onStartTurn();
  });
}

export function applyReadyLanguage(): void {
  const pickerTitle = document.getElementById('describer-picker-title');
  if (pickerTitle) {
    pickerTitle.textContent = t('describerPickerTitle');
  }

  const pickerMenu = document.getElementById('describer-picker-menu');
  if (pickerMenu) {
    pickerMenu.setAttribute('aria-label', t('describerPickerTitle'));
  }

  if (gameState.currentScreen === 'ready' && gameState.teams[gameState.currentTeamIndex]) {
    renderReadyScreen();
  }
}

export function renderReadyScreen(): void {
  const activeTeam = gameState.teams[gameState.currentTeamIndex];
  if (!activeTeam) return;

  setDescriberPickerOpen(false);

  const roundBadge = document.getElementById('ready-round-badge');
  if (roundBadge) {
    roundBadge.textContent = t('roundBadge', gameState.currentRound, gameState.totalRounds);
  }

  const readyTeamName = document.getElementById('ready-team-name');
  if (readyTeamName) {
    readyTeamName.textContent = activeTeam.name;
    readyTeamName.dataset.team = String(gameState.currentTeamIndex);
  }

  const describer = getCurrentDescriber();
  const eligible = activeTeam ? getEligibleDescriberIndices(activeTeam) : [];
  const canSwitchDescriber = describer !== null && eligible.length >= 2;

  const describerBadge = document.getElementById('ready-describer-badge') as HTMLButtonElement | null;
  const describerText = document.getElementById('ready-describer-text');
  const describerChevron = document.getElementById('ready-describer-chevron');

  if (describerBadge && describerText) {
    describerBadge.setAttribute('aria-haspopup', 'listbox');
    describerBadge.setAttribute('aria-expanded', 'false');

    if (describer !== null) {
      describerText.textContent = t('getReadyDescriber', describer.name);
      describerBadge.classList.remove('hidden');
      describerBadge.classList.toggle('is-interactive', canSwitchDescriber);
      describerBadge.disabled = !canSwitchDescriber;
      describerBadge.title = canSwitchDescriber ? t('changeDescriberTooltip') : '';
      describerChevron?.classList.toggle('hidden', !canSwitchDescriber);
    } else {
      describerBadge.classList.add('hidden');
      describerBadge.classList.remove('is-interactive');
      describerBadge.disabled = true;
      describerBadge.title = '';
      describerChevron?.classList.add('hidden');
    }
  }

  const pickerTitle = document.getElementById('describer-picker-title');
  if (pickerTitle) {
    pickerTitle.textContent = t('describerPickerTitle');
  }
  const pickerMenu = document.getElementById('describer-picker-menu');
  if (pickerMenu) {
    pickerMenu.setAttribute('aria-label', t('describerPickerTitle'));
  }
  renderDescriberPickerOptions(activeTeam, eligible);

  const readySubtitle = document.getElementById('ready-subtitle');
  if (readySubtitle) {
    readySubtitle.textContent = t('readySubtitle');
  }

  const btnStartTurnText = document.getElementById('btn-start-turn-text');
  if (btnStartTurnText) {
    btnStartTurnText.textContent = t('startTurnBtn');
  }

  const scoreboard = document.getElementById('ready-scoreboard');
  if (scoreboard) {
    scoreboard.textContent = '';
    gameState.teams.forEach((team, idx) => {
      const box = document.createElement('div');
      box.className = `panel ready-score-box${idx === gameState.currentTeamIndex ? ' is-active' : ''}`;
      box.dataset.team = String(idx);

      const head = document.createElement('div');
      head.className = 'ready-score-head';

      const dot = document.createElement('span');
      dot.className = 'team-dot team-dot-scoped';

      const label = document.createElement('p');
      label.className = 'ready-score-label truncate';
      label.textContent = team.name;

      head.appendChild(dot);
      head.appendChild(label);

      const scoreNum = document.createElement('p');
      scoreNum.className = 'ready-score-num';
      scoreNum.textContent = String(team.score);

      box.appendChild(head);
      box.appendChild(scoreNum);
      scoreboard.appendChild(box);
    });
  }

  const btnStartTurn = document.getElementById('btn-start-turn') as HTMLButtonElement | null;
  if (btnStartTurn) {
    btnStartTurn.disabled = false;
  }
}

export function setReadyStartEnabled(enabled: boolean): void {
  const btnStartTurn = document.getElementById('btn-start-turn') as HTMLButtonElement | null;
  if (btnStartTurn) {
    btnStartTurn.disabled = !enabled;
  }
}
