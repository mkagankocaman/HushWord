import { getCurrentDescriber } from '../../game/turn';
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
  if (!activeTeam) return;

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
  const describerBadge = document.getElementById('ready-describer-badge');
  const describerText = document.getElementById('ready-describer-text');
  if (describerBadge && describerText) {
    if (describer) {
      describerText.textContent = t('getReadyDescriber', describer.name);
      describerBadge.classList.remove('hidden');
    } else {
      describerBadge.classList.add('hidden');
    }
  }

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
