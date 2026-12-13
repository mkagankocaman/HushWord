import { t } from '../../i18n';
import { gameState } from '../../state/gameState';

export interface ReadyScreenCallbacks {
  onStartTurn: () => void;
}

export function initReadyScreen(callbacks: ReadyScreenCallbacks): void {
  const btnStartTurn = document.getElementById('btn-start-turn') as HTMLButtonElement | null;
  if (!btnStartTurn) return;

  btnStartTurn.addEventListener('click', () => {
    callbacks.onStartTurn();
  });
}

export function renderReadyScreen(): void {
  const activeTeam = gameState.teams[gameState.currentTeamIndex];

  const roundBadge = document.getElementById('ready-round-badge');
  if (roundBadge) {
    roundBadge.textContent = t('roundBadge', gameState.currentRound, gameState.totalRounds);
  }

  const readyTeamName = document.getElementById('ready-team-name');
  if (readyTeamName) {
    readyTeamName.textContent = activeTeam.name;
    readyTeamName.classList.toggle('is-team-a', gameState.currentTeamIndex === 0);
    readyTeamName.classList.toggle('is-team-b', gameState.currentTeamIndex === 1);
  }

  const readySubtitle = document.getElementById('ready-subtitle');
  if (readySubtitle) {
    readySubtitle.textContent = t('readySubtitle');
  }

  const btnStartTurnText = document.getElementById('btn-start-turn-text');
  if (btnStartTurnText) {
    btnStartTurnText.textContent = t('startTurnBtn');
  }

  const t1Label = document.getElementById('ready-score-team1-label');
  const t1Score = document.getElementById('ready-score-team1');
  const t2Label = document.getElementById('ready-score-team2-label');
  const t2Score = document.getElementById('ready-score-team2');

  if (t1Label) t1Label.textContent = gameState.teams[0].name;
  if (t1Score) t1Score.textContent = String(gameState.teams[0].score);
  if (t2Label) t2Label.textContent = gameState.teams[1].name;
  if (t2Score) t2Score.textContent = String(gameState.teams[1].score);

  const box1 = document.getElementById('ready-score-box-1');
  const box2 = document.getElementById('ready-score-box-2');
  if (box1) box1.classList.toggle('is-active', gameState.currentTeamIndex === 0);
  if (box2) box2.classList.toggle('is-active', gameState.currentTeamIndex === 1);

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
