import { soundManager } from '../../audio/SoundManager';
import { bestDescriber, rankTeams } from '../../game/scoring';
import { t } from '../../i18n';
import { haptics } from '../../platform/haptics';
import { releaseWakeLock } from '../../platform/wakeLock';
import { gameState } from '../../state/gameState';
import { createIcon, mountIcon } from '../icons';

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

  const { ranked, isDraw, winnerIndices } = rankTeams(gameState.teams);

  const emblem = document.getElementById('gameover-emblem');
  mountIcon(emblem, isDraw ? 'scale' : 'trophy');

  const titleEl = document.getElementById('gameover-title');
  if (titleEl) titleEl.textContent = t('gameOverTitle');

  const winnerEl = document.getElementById('gameover-winner-text');
  if (winnerEl) {
    if (!isDraw && winnerIndices.length === 1) {
      winnerEl.textContent = t('winnerBanner', gameState.teams[winnerIndices[0]]?.name ?? '');
    } else if (isDraw && winnerIndices.length < gameState.teams.length) {
      const tiedNames = winnerIndices
        .map((idx) => gameState.teams[idx]?.name ?? '')
        .filter(Boolean)
        .join(' & ');
      winnerEl.textContent = t('drawTeamsBanner', tiedNames);
    } else {
      winnerEl.textContent = t('drawBanner');
    }
  }

  const finalScoresTitle = document.getElementById('lbl-final-scores');
  if (finalScoresTitle) finalScoresTitle.textContent = t('finalScoresTitle');

  const restartText = document.getElementById('btn-restart-text');
  if (restartText) restartText.textContent = t('newGameBtn');

  // Best Describer trophy card (hidden cleanly when no team has participating players)
  const bestCard = document.getElementById('gameover-best-describer');
  const bestLabel = document.getElementById('lbl-best-describer-title');
  const bestName = document.getElementById('best-describer-name');
  const bestMeta = document.getElementById('best-describer-meta');
  const bestScoreEl = document.getElementById('best-describer-score');

  const best = bestDescriber(gameState.teams, gameState.tabuPenalty);
  if (bestCard) {
    if (best) {
      if (bestLabel) bestLabel.textContent = t('bestDescriberTitle');
      if (bestName) bestName.textContent = best.player.name;
      if (bestMeta) bestMeta.textContent = best.teamName;
      if (bestScoreEl) {
        bestScoreEl.textContent =
          best.netScore >= 0 ? `+${best.netScore}` : `${best.netScore}`;
        bestScoreEl.classList.toggle('is-negative', best.netScore < 0);
      }
      bestCard.classList.remove('hidden');
    } else {
      bestCard.classList.add('hidden');
    }
  }

  // Ranked N-team scoreboard with optional collapsible player stats
  const scoresContainer = document.getElementById('gameover-scores');
  if (!scoresContainer) return;
  scoresContainer.textContent = '';

  ranked.forEach((entry) => {
    const card = document.createElement('div');
    card.className = `gameover-score-card${entry.isWinner ? ' is-winner' : ''}`;
    card.dataset.team = String(entry.teamIndex);

    const hasPlayers = entry.team.players.length > 0;
    const bodyId = `gameover-players-${entry.teamIndex}`;

    let row: HTMLButtonElement | HTMLDivElement;
    if (hasPlayers) {
      const triggerBtn = document.createElement('button');
      triggerBtn.type = 'button';
      triggerBtn.className = 'gameover-score-row gameover-score-trigger';
      triggerBtn.setAttribute('aria-expanded', 'false');
      triggerBtn.setAttribute('aria-controls', bodyId);
      row = triggerBtn;
    } else {
      const staticRow = document.createElement('div');
      staticRow.className = 'gameover-score-row';
      row = staticRow;
    }

    const nameWrap = document.createElement('span');
    nameWrap.className = 'gameover-team-wrap';

    const rankEl = document.createElement('span');
    rankEl.className = 'gameover-rank-badge';
    rankEl.textContent = `#${entry.rank}`;

    const dot = document.createElement('span');
    dot.className = 'team-dot team-dot-scoped';

    const nameEl = document.createElement('span');
    nameEl.className = 'gameover-team-name truncate';
    nameEl.textContent = entry.team.name;

    nameWrap.appendChild(rankEl);
    nameWrap.appendChild(dot);

    if (hasPlayers) {
      const teamText = document.createElement('span');
      teamText.className = 'gameover-team-text';

      const subtitle = document.createElement('span');
      subtitle.className = 'gameover-players-subtitle';
      subtitle.textContent = t('playersBadge', entry.team.players.length);

      teamText.appendChild(nameEl);
      teamText.appendChild(subtitle);
      nameWrap.appendChild(teamText);
    } else {
      nameWrap.appendChild(nameEl);
    }

    const scoreRight = document.createElement('span');
    scoreRight.className = 'gameover-score-right';

    const scoreEl = document.createElement('span');
    scoreEl.className = 'gameover-score-text';
    scoreEl.textContent = `${entry.team.score} ${t('pointsSuffix')}`;
    scoreRight.appendChild(scoreEl);

    if (hasPlayers) {
      const chevron = document.createElement('span');
      chevron.className = 'gameover-players-chevron';
      chevron.appendChild(createIcon('chevronDown'));
      scoreRight.appendChild(chevron);
    }

    row.appendChild(nameWrap);
    row.appendChild(scoreRight);
    card.appendChild(row);

    if (hasPlayers) {
      const body = document.createElement('div');
      body.id = bodyId;
      body.className = 'gameover-players-body';
      body.setAttribute('aria-hidden', 'true');
      body.setAttribute('inert', '');

      const clip = document.createElement('div');
      clip.className = 'gameover-players-clip';

      const inner = document.createElement('div');
      inner.className = 'gameover-players-inner';

      entry.team.players.forEach((player) => {
        const pRow = document.createElement('div');
        pRow.className = 'gameover-player-row';

        const pName = document.createElement('span');
        pName.className = 'gameover-player-name truncate';
        pName.textContent = player.name;

        const pStats = document.createElement('div');
        pStats.className = 'gameover-player-stats';

        const statCorrect = document.createElement('span');
        statCorrect.className = 'gameover-pstat gameover-pstat-correct';
        statCorrect.appendChild(createIcon('check'));
        statCorrect.append(String(player.stats.correct));

        const statTabu = document.createElement('span');
        statTabu.className = 'gameover-pstat gameover-pstat-tabu';
        statTabu.appendChild(createIcon('x'));
        statTabu.append(String(player.stats.tabu));

        const statPass = document.createElement('span');
        statPass.className = 'gameover-pstat gameover-pstat-pass';
        statPass.appendChild(createIcon('skipForward'));
        statPass.append(String(player.stats.pass));

        pStats.appendChild(statCorrect);
        pStats.appendChild(statTabu);
        pStats.appendChild(statPass);

        pRow.appendChild(pName);
        pRow.appendChild(pStats);
        inner.appendChild(pRow);
      });

      clip.appendChild(inner);
      body.appendChild(clip);

      row.addEventListener('click', () => {
        const expanded = card.classList.toggle('is-expanded');
        row.setAttribute('aria-expanded', String(expanded));
        body.setAttribute('aria-hidden', String(!expanded));
        body.toggleAttribute('inert', !expanded);
        soundManager.playUiTick();
        void haptics.trigger('tick');
      });

      card.appendChild(body);
    }

    scoresContainer.appendChild(card);
  });
}
