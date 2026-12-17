import type { ActionType } from '../../types';
import { soundManager } from '../../audio/SoundManager';
import {
  advanceToNextTurn,
  calculateDraftBreakdown,
  calculateTurnBreakdown,
  commitDraftHistoryTypes,
  hasDraftChanges,
  recalculateActiveTeamScore,
} from '../../game/scoring';
import { getCurrentDescriber } from '../../game/turn';
import { t } from '../../i18n';
import { haptics } from '../../platform/haptics';
import { gameState } from '../../state/gameState';
import {
  type CompositorAnimHandle,
  formatTransform,
  runFade,
  runSpring,
  runWaapi,
} from '../card/compositorAnim';
import { createIcon } from '../icons';
import { prefersReducedMotion } from '../motionPrefs';

export interface SummaryScreenCallbacks {
  onNextTurn: (nextScreen: 'ready' | 'gameover') => void;
  onHistoryCommitted?: () => void;
}

let draftTypes: ActionType[] | null = null;
let isReviewModalOpen = false;
let activeNetScoreAnim: CompositorAnimHandle | null = null;
let activeModalAnim: CompositorAnimHandle | null = null;
let activeSheetAnim: CompositorAnimHandle | null = null;

function stopReviewModalAnimations(): void {
  activeModalAnim?.stop();
  activeModalAnim = null;
  activeSheetAnim?.stop();
  activeSheetAnim = null;
}

function formatSignedScore(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
}

function updateSummaryOverview(shouldAnimateNet: boolean): void {
  const breakdown = calculateTurnBreakdown(gameState.turnHistory, gameState.tabuPenalty);
  const netScore = recalculateActiveTeamScore();

  const netScoreEl = document.getElementById('summary-net-score');
  if (netScoreEl) {
    netScoreEl.textContent = formatSignedScore(netScore);
    netScoreEl.classList.toggle('is-negative', netScore < 0);

    if (shouldAnimateNet && !prefersReducedMotion()) {
      activeNetScoreAnim = runSpring(
        netScoreEl,
        { x: 0, y: 0, rot: 0, scale: 1.14 },
        { x: 0, y: 0, rot: 0, scale: 1 },
        { stiffness: 460, damping: 24 },
        { fill: 'none', cancel: activeNetScoreAnim },
      );
    }
  }

  const correctEl = document.getElementById('summary-count-correct');
  const tabuEl = document.getElementById('summary-count-tabu');
  const passEl = document.getElementById('summary-count-pass');
  if (correctEl) correctEl.textContent = String(breakdown.correctCount);
  if (tabuEl) tabuEl.textContent = String(breakdown.tabuCount);
  if (passEl) passEl.textContent = String(breakdown.passCount);

  const count = gameState.turnHistory.length;
  const emptyNote = document.getElementById('summary-empty-note');
  emptyNote?.classList.toggle('hidden', count > 0);

  const btnReview = document.getElementById('btn-open-review') as HTMLButtonElement | null;
  const btnReviewText = document.getElementById('btn-open-review-text');
  if (btnReviewText) {
    btnReviewText.textContent = t('reviewWordsBtn', count);
  }
  if (btnReview) {
    btnReview.disabled = count === 0;
  }
}

function updateDraftHeaderState(): void {
  if (!draftTypes) return;

  const committedBreakdown = calculateTurnBreakdown(gameState.turnHistory, gameState.tabuPenalty);
  const draftBreakdown = calculateDraftBreakdown(
    gameState.turnHistory,
    draftTypes,
    gameState.tabuPenalty,
  );
  const dirty = hasDraftChanges(gameState.turnHistory, draftTypes);

  const draftValueEl = document.getElementById('review-draft-score-value');
  if (draftValueEl) {
    if (dirty && draftBreakdown.netScore !== committedBreakdown.netScore) {
      draftValueEl.textContent = `${formatSignedScore(committedBreakdown.netScore)} → ${formatSignedScore(draftBreakdown.netScore)}`;
    } else {
      draftValueEl.textContent = formatSignedScore(draftBreakdown.netScore);
    }
    draftValueEl.classList.toggle('is-negative', draftBreakdown.netScore < 0);
    draftValueEl.classList.toggle('is-dirty', dirty);
  }

  const hintEl = document.getElementById('review-modal-hint');
  if (hintEl) {
    hintEl.textContent = dirty ? t('reviewHint') : t('reviewNoChangesHint');
  }

  const btnSave = document.getElementById('btn-review-save') as HTMLButtonElement | null;
  if (btnSave) {
    btnSave.disabled = !dirty;
  }
}

function renderDraftHistoryList(): void {
  const historyContainer = document.getElementById('summary-history-list');
  if (!historyContainer || !draftTypes) return;
  historyContainer.textContent = '';

  const activeDraft = draftTypes;

  gameState.turnHistory.forEach((item, index) => {
    const currentDraftType = activeDraft[index] ?? item.type;

    const cardContainer = document.createElement('div');
    cardContainer.className = 'history-item-card';

    const row = document.createElement('div');
    row.className = 'history-row';

    // Interactive accordion trigger button (reveals 5 forbidden words)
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

    // 3-way inline reclassification segmented control (draft-only!)
    const btnGroup = document.createElement('div');
    btnGroup.className = 'review-btn-group';
    btnGroup.setAttribute('role', 'group');

    const btnCorrect = document.createElement('button');
    btnCorrect.type = 'button';
    btnCorrect.className = `review-btn ${currentDraftType === 'correct' ? 'active-correct' : ''}`;
    btnCorrect.textContent = t('reviewCorrect');

    const btnTabu = document.createElement('button');
    btnTabu.type = 'button';
    btnTabu.className = `review-btn ${currentDraftType === 'tabu' ? 'active-tabu' : ''}`;
    btnTabu.textContent = t('reviewForbidden', gameState.tabuPenalty);

    const btnPass = document.createElement('button');
    btnPass.type = 'button';
    btnPass.className = `review-btn ${currentDraftType === 'pass' ? 'active-pass' : ''}`;
    btnPass.textContent = t('reviewPass');

    const syncButtons = (nextType: ActionType): void => {
      btnCorrect.classList.toggle('active-correct', nextType === 'correct');
      btnTabu.classList.toggle('active-tabu', nextType === 'tabu');
      btnPass.classList.toggle('active-pass', nextType === 'pass');
    };

    const reclassifyDraft = (
      nextType: ActionType,
      hapticType: 'correct' | 'tabu' | 'pass',
    ): void => {
      if (!draftTypes || draftTypes[index] === nextType) return;
      draftTypes[index] = nextType;
      soundManager.playUiTick();
      void haptics.trigger(hapticType);
      syncButtons(nextType);
      updateDraftHeaderState();
    };

    btnCorrect.addEventListener('click', (e) => {
      e.stopPropagation();
      reclassifyDraft('correct', 'correct');
    });

    btnTabu.addEventListener('click', (e) => {
      e.stopPropagation();
      reclassifyDraft('tabu', 'tabu');
    });

    btnPass.addEventListener('click', (e) => {
      e.stopPropagation();
      reclassifyDraft('pass', 'pass');
    });

    btnGroup.appendChild(btnCorrect);
    btnGroup.appendChild(btnTabu);
    btnGroup.appendChild(btnPass);

    row.appendChild(toggleBtn);
    row.appendChild(btnGroup);
    cardContainer.appendChild(row);

    // Accordion body revealing 5 forbidden words (Grid 0fr -> 1fr with BFC clip wrapper)
    const accordion = document.createElement('div');
    accordion.className = 'history-accordion';

    const clip = document.createElement('div');
    clip.className = 'history-accordion-clip';

    const inner = document.createElement('div');
    inner.className = 'history-accordion-inner';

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

    inner.appendChild(label);
    inner.appendChild(tagsGrid);
    clip.appendChild(inner);
    accordion.appendChild(clip);
    cardContainer.appendChild(accordion);

    historyContainer.appendChild(cardContainer);
  });
}

function openReviewModal(): void {
  if (gameState.turnHistory.length === 0) return;

  const modal = document.getElementById('review-modal');
  const sheet = document.getElementById('review-modal-sheet');
  if (!modal) return;

  // Snapshot draft copy so real turnHistory & scores stay untouched until explicit Save
  draftTypes = gameState.turnHistory.map((item) => item.type);
  isReviewModalOpen = true;

  renderDraftHistoryList();
  updateDraftHeaderState();

  stopReviewModalAnimations();
  modal.classList.remove('hidden');

  if (prefersReducedMotion()) {
    modal.style.opacity = '1';
    if (sheet) {
      sheet.style.opacity = '1';
      sheet.style.transform = 'none';
    }
    return;
  }

  activeModalAnim = runFade(modal, 0, 1, 180, 'ease-out');
  if (sheet) {
    activeSheetAnim = runSpring(
      sheet,
      { x: 0, y: 10, rot: 0, scale: 0.96, opacity: 0 },
      { x: 0, y: 0, rot: 0, scale: 1, opacity: 1 },
      { stiffness: 380, damping: 30 },
    );
  }
}

export function closeReviewModal(immediate = false): void {
  const modal = document.getElementById('review-modal');
  const sheet = document.getElementById('review-modal-sheet');

  draftTypes = null;
  if (!modal) return;
  if (!isReviewModalOpen && modal.classList.contains('hidden')) return;
  isReviewModalOpen = false;
  stopReviewModalAnimations();

  if (immediate || prefersReducedMotion()) {
    modal.classList.add('hidden');
    return;
  }

  const fadeHandle = runFade(modal, 1, 0, 150, 'ease-in');
  activeModalAnim = fadeHandle;

  if (sheet) {
    activeSheetAnim = runWaapi(
      sheet,
      [
        { transform: formatTransform({ x: 0, y: 0, rot: 0, scale: 1 }), opacity: 1 },
        { transform: formatTransform({ x: 0, y: 0, rot: 0, scale: 0.97 }), opacity: 0 },
      ],
      { duration: 150, easing: 'ease-in', fill: 'forwards' },
    );
  }

  void fadeHandle.finished.then(() => {
    if (!isReviewModalOpen && activeModalAnim === fadeHandle) {
      stopReviewModalAnimations();
      modal.classList.add('hidden');
    }
  });
}

export function isSummaryReviewModalOpen(): boolean {
  return isReviewModalOpen;
}

export function applySummaryLanguage(): void {
  const textMap: Record<string, string> = {
    'summary-title': t('summaryTitle'),
    'summary-net-label': t('summaryNetLabel'),
    'lbl-summary-correct': t('summaryCorrectLabel'),
    'lbl-summary-tabu': t('summaryForbiddenLabel'),
    'lbl-summary-pass': t('summaryPassLabel'),
    'summary-empty-note': t('noWordsPlayed'),
    'btn-next-turn-text': t('nextTurnBtn'),
    'review-modal-title': t('reviewModalTitle'),
    'review-draft-score-label': t('reviewDraftScoreLabel'),
    'btn-review-cancel': t('reviewCancelBtn'),
    'btn-review-save': t('reviewSaveBtn'),
  };

  Object.entries(textMap).forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  });

  const btnClose = document.getElementById('btn-review-close');
  if (btnClose) btnClose.setAttribute('aria-label', t('reviewCancelBtn'));

  const btnReviewText = document.getElementById('btn-open-review-text');
  if (btnReviewText) {
    btnReviewText.textContent = t('reviewWordsBtn', gameState.turnHistory.length);
  }
}

export function renderSummaryScreen(): void {
  closeReviewModal(true);
  applySummaryLanguage();

  const activeTeam = gameState.teams[gameState.currentTeamIndex];
  const describer = getCurrentDescriber();
  const teamTitle = document.getElementById('summary-team-title');
  if (teamTitle && activeTeam) {
    teamTitle.textContent = describer
      ? t('summaryTeamDescriberSubtitle', activeTeam.name, describer.name)
      : t('summaryTeamSubtitle', activeTeam.name);
  }

  updateSummaryOverview(false);
}

export function initSummaryScreen(callbacks: SummaryScreenCallbacks): void {
  const btnNextTurn = document.getElementById('btn-next-turn');
  const btnOpenReview = document.getElementById('btn-open-review');
  const modal = document.getElementById('review-modal');
  const btnClose = document.getElementById('btn-review-close');
  const btnCancel = document.getElementById('btn-review-cancel');
  const btnSave = document.getElementById('btn-review-save');

  btnOpenReview?.addEventListener('click', () => {
    if (gameState.turnHistory.length === 0) return;
    soundManager.playUiTick();
    void haptics.trigger('tick');
    openReviewModal();
  });

  const discardAndClose = (): void => {
    soundManager.playUiTick();
    void haptics.trigger('tick');
    closeReviewModal(false);
  };

  btnCancel?.addEventListener('click', discardAndClose);
  btnClose?.addEventListener('click', discardAndClose);

  // Clicking the dimmed backdrop outside the modal sheet discards changes
  modal?.addEventListener('click', (event) => {
    if (event.target === modal) {
      discardAndClose();
    }
  });

  // Escape key closes and discards draft changes
  window.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape' && isReviewModalOpen) {
      event.preventDefault();
      discardAndClose();
    }
  });

  // Explicit Save commits draftTypes -> real turnHistory and updates Summary Net Score + breakdown
  btnSave?.addEventListener('click', () => {
    if (!draftTypes || !hasDraftChanges(gameState.turnHistory, draftTypes)) return;
    commitDraftHistoryTypes(gameState.turnHistory, draftTypes);
    soundManager.playCorrect();
    void haptics.trigger('correct');
    closeReviewModal(false);
    updateSummaryOverview(true);
    callbacks.onHistoryCommitted?.();
  });

  btnNextTurn?.addEventListener('click', () => {
    closeReviewModal(true);
    soundManager.playUiTick();
    void haptics.trigger('pass');
    const nextScreen = advanceToNextTurn();
    callbacks.onNextTurn(nextScreen);
  });
}
