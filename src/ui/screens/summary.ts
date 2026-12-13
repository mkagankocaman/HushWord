import { animate } from 'motion';
import type { ActionType } from '../../types';
import { soundManager } from '../../audio/SoundManager';
import { advanceToNextTurn, recalculateActiveTeamScore } from '../../game/scoring';
import { t } from '../../i18n';
import { haptics } from '../../platform/haptics';
import { gameState } from '../../state/gameState';
import { createIcon } from '../icons';

export interface SummaryScreenCallbacks {
  onNextTurn: (nextScreen: 'ready' | 'gameover') => void;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function updateNetScoreDisplay(shouldAnimate: boolean): void {
  const netScore = recalculateActiveTeamScore();
  const netScoreEl = document.getElementById('summary-net-score');
  if (!netScoreEl) return;

  netScoreEl.textContent = netScore >= 0 ? `+${netScore}` : `${netScore}`;
  netScoreEl.classList.toggle('is-negative', netScore < 0);

  if (shouldAnimate && !prefersReducedMotion()) {
    animate(
      netScoreEl,
      { scale: [1.14, 1] },
      { type: 'spring', stiffness: 500, damping: 24 },
    );
  }
}

export function applySummaryLanguage(): void {
  const textMap: Record<string, string> = {
    'summary-title': t('summaryTitle'),
    'summary-net-label': t('summaryNetLabel'),
    'summary-history-title': t('playedWordsTitle'),
    'summary-hint-text': t('reviewHint'),
    'btn-next-turn-text': t('nextTurnBtn'),
  };

  Object.entries(textMap).forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  });
}

function renderSummaryHistoryList(): void {
  const historyContainer = document.getElementById('summary-history-list');
  if (!historyContainer) return;
  historyContainer.textContent = '';

  if (gameState.turnHistory.length === 0) {
    const emptyMsg = document.createElement('p');
    emptyMsg.className = 'history-empty-msg';
    emptyMsg.textContent = t('noWordsPlayed');
    historyContainer.appendChild(emptyMsg);
    return;
  }

  gameState.turnHistory.forEach((item) => {
    const cardContainer = document.createElement('div');
    cardContainer.className = 'history-item-card';

    const row = document.createElement('div');
    row.className = 'history-row';

    // Interactive accordion trigger button
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'history-word-toggle';
    toggleBtn.setAttribute('aria-expanded', 'false');
    toggleBtn.title = t('reviewHint');

    const chevronWrap = document.createElement('span');
    chevronWrap.className = 'history-chevron';
    chevronWrap.appendChild(createIcon('chevronDown'));

    const wordSpan = document.createElement('span');
    wordSpan.className = 'history-word-text truncate';
    wordSpan.textContent = item.card.word;

    toggleBtn.appendChild(chevronWrap);
    toggleBtn.appendChild(wordSpan);

    toggleBtn.addEventListener('click', () => {
      const expanded = cardContainer.classList.toggle('expanded');
      toggleBtn.setAttribute('aria-expanded', String(expanded));
      soundManager.playUiTick();
      void haptics.trigger('tick');
    });

    // 3-way inline reclassification segmented control
    const btnGroup = document.createElement('div');
    btnGroup.className = 'review-btn-group';
    btnGroup.setAttribute('role', 'group');

    const btnCorrect = document.createElement('button');
    btnCorrect.type = 'button';
    btnCorrect.className = `review-btn ${item.type === 'correct' ? 'active-correct' : ''}`;
    btnCorrect.textContent = t('reviewCorrect');

    const btnTabu = document.createElement('button');
    btnTabu.type = 'button';
    btnTabu.className = `review-btn ${item.type === 'tabu' ? 'active-tabu' : ''}`;
    btnTabu.textContent = t('reviewForbidden', gameState.tabuPenalty);

    const btnPass = document.createElement('button');
    btnPass.type = 'button';
    btnPass.className = `review-btn ${item.type === 'pass' ? 'active-pass' : ''}`;
    btnPass.textContent = t('reviewPass');

    const syncButtons = (nextType: ActionType): void => {
      btnCorrect.classList.toggle('active-correct', nextType === 'correct');
      btnTabu.classList.toggle('active-tabu', nextType === 'tabu');
      btnPass.classList.toggle('active-pass', nextType === 'pass');
    };

    const reclassify = (nextType: ActionType, hapticType: 'correct' | 'tabu' | 'pass'): void => {
      if (item.type === nextType) return;
      item.type = nextType;
      soundManager.playUiTick();
      void haptics.trigger(hapticType);
      syncButtons(nextType);
      updateNetScoreDisplay(true);
    };

    btnCorrect.addEventListener('click', (e) => {
      e.stopPropagation();
      reclassify('correct', 'correct');
    });

    btnTabu.addEventListener('click', (e) => {
      e.stopPropagation();
      reclassify('tabu', 'tabu');
    });

    btnPass.addEventListener('click', (e) => {
      e.stopPropagation();
      reclassify('pass', 'pass');
    });

    btnGroup.appendChild(btnCorrect);
    btnGroup.appendChild(btnTabu);
    btnGroup.appendChild(btnPass);

    row.appendChild(toggleBtn);
    row.appendChild(btnGroup);
    cardContainer.appendChild(row);

    // Accordion body revealing 5 forbidden words
    const accordion = document.createElement('div');
    accordion.className = 'history-accordion';

    const label = document.createElement('div');
    label.className = 'accordion-label';
    label.textContent = t('forbiddenWordsLabel');

    const tagsGrid = document.createElement('div');
    tagsGrid.className = 'accordion-tags-grid';

    if (Array.isArray(item.card.forbidden)) {
      item.card.forbidden.forEach((word) => {
        const tag = document.createElement('span');
        tag.className = 'accordion-tag';
        tag.textContent = word;
        tagsGrid.appendChild(tag);
      });
    }

    accordion.appendChild(label);
    accordion.appendChild(tagsGrid);
    cardContainer.appendChild(accordion);

    historyContainer.appendChild(cardContainer);
  });
}

export function renderSummaryScreen(): void {
  applySummaryLanguage();

  const activeTeam = gameState.teams[gameState.currentTeamIndex];
  const teamTitle = document.getElementById('summary-team-title');
  if (teamTitle) {
    teamTitle.textContent = t('summaryTeamSubtitle', activeTeam.name);
  }

  renderSummaryHistoryList();
  updateNetScoreDisplay(false);
}

export function initSummaryScreen(callbacks: SummaryScreenCallbacks): void {
  const btnNextTurn = document.getElementById('btn-next-turn');
  if (!btnNextTurn) return;

  btnNextTurn.addEventListener('click', () => {
    soundManager.playUiTick();
    void haptics.trigger('pass');
    const nextScreen = advanceToNextTurn();
    callbacks.onNextTurn(nextScreen);
  });
}
