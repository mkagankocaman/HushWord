import { soundManager } from '../../audio/SoundManager';
import { determineWinner } from '../../game/scoring';
import { t } from '../../i18n';
import { haptics } from '../../platform/haptics';
import { releaseWakeLock } from '../../platform/wakeLock';
import { gameState } from '../../state/gameState';
import { mountIcon } from '../icons';

export interface GameOverScreenCallbacks {
  onRestart: () => void;
}

export function initGameOverScreen(callbacks: GameOverScreenCallbacks): void {
  const btnRestart = document.getElementById('btn-restart');
  if (!btnRestart) return;

  btnRestart.addEventListener('click', () => {
    soundManager.playUiTick();
    void haptics.trigger('pass');
    callbacks.onRestart();
  });
}

export function renderGameOverScreen(): void {
  void releaseWakeLock();

  const [t1, t2] = gameState.teams;
  const { winnerIndex, isDraw } = determineWinner(gameState.teams);

  const emblem = document.getElementById('gameover-emblem');
  mountIcon(emblem, isDraw ? 'scale' : 'trophy');

  const titleEl = document.getElementById('gameover-title');
  if (titleEl) titleEl.textContent = t('gameOverTitle');

  const winnerEl = document.getElementById('gameover-winner-text');
  if (winnerEl) {
    if (winnerIndex === 0) {
      winnerEl.textContent = t('winnerBanner', t1.name);
    } else if (winnerIndex === 1) {
      winnerEl.textContent = t('winnerBanner', t2.name);
    } else {
      winnerEl.textContent = t('drawBanner');
    }
  }

  const finalScoresTitle = document.getElementById('lbl-final-scores');
  if (finalScoresTitle) finalScoresTitle.textContent = t('finalScoresTitle');

  const restartText = document.getElementById('btn-restart-text');
  if (restartText) restartText.textContent = t('newGameBtn');

  const scoresContainer = document.getElementById('gameover-scores');
  if (!scoresContainer) return;
  scoresContainer.textContent = '';

  const rows: Array<{
    teamName: string;
    score: number;
    rowClass: string;
    dotClass: string;
    isWinner: boolean;
  }> = [
    {
      teamName: t1.name,
      score: t1.score,
      rowClass: 'gameover-score-row-a',
      dotClass: 'team-dot-a',
      isWinner: winnerIndex === 0,
    },
    {
      teamName: t2.name,
      score: t2.score,
      rowClass: 'gameover-score-row-b',
      dotClass: 'team-dot-b',
      isWinner: winnerIndex === 1,
    },
  ];

  // Show winning team first if team 2 won
  if (winnerIndex === 1) {
    rows.reverse();
  }

  rows.forEach((entry) => {
    const row = document.createElement('div');
    row.className = `gameover-score-row ${entry.rowClass}${entry.isWinner ? ' is-winner' : ''}`;

    const nameWrap = document.createElement('div');
    nameWrap.className = 'gameover-team-wrap';

    const dot = document.createElement('span');
    dot.className = `team-dot ${entry.dotClass}`;

    const nameEl = document.createElement('span');
    nameEl.className = 'gameover-team-name truncate';
    nameEl.textContent = entry.teamName;

    nameWrap.appendChild(dot);
    nameWrap.appendChild(nameEl);

    const scoreEl = document.createElement('span');
    scoreEl.className = 'gameover-score-text';
    scoreEl.textContent = `${entry.score} ${t('pointsSuffix')}`;

    row.appendChild(nameWrap);
    row.appendChild(scoreEl);
    scoresContainer.appendChild(row);
  });
}
