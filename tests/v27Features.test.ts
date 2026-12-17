import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';
import {
  advanceToNextTurn,
  findNextEligibleDescriberIdx,
  getEligibleDescriberIndices,
} from '../src/game/scoring';
import {
  computeTeamSplitCounts,
  distributePlayersRandomly,
  parsePlayerNamesInput,
} from '../src/game/teamShuffler';
import { getCurrentDescriber, selectUpcomingDescriber } from '../src/game/turn';
import { createTeam, gameState } from '../src/state/gameState';
import { PLAYERS_PER_TEAM_MAX, type Card } from '../src/types';
import { renderGameOverScreen } from '../src/ui/screens/gameover';
import { renderReadyScreen } from '../src/ui/screens/ready';

function readRepoFile(relFromTests: string): string {
  const proc = (
    globalThis as unknown as {
      process: {
        getBuiltinModule: (id: string) => {
          readFileSync: (fileUrl: URL, encoding: 'utf8') => string;
        };
      };
    }
  ).process;
  const fs = proc.getBuiltinModule('node:fs');
  return fs.readFileSync(new URL(relFromTests, import.meta.url), 'utf8');
}

function makeSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function extractCssBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  return match?.[1] ?? '';
}

const makeCard = (id: number): Card => ({
  id,
  word: `WORD_${id}`,
  forbidden: ['F1', 'F2', 'F3', 'F4', 'F5'],
});

describe('HushWord v2.7 — teamShuffler.ts', () => {
  it('parses newline, comma, and semicolon delimited names, trims, clamps to 16 chars, and drops blanks', () => {
    const raw = '  Can , Deniz;\nBora\r\n\n  ;\tMert\nSuperLongTurkishPlayerName12345  ';
    expect(parsePlayerNamesInput(raw)).toEqual([
      'Can',
      'Deniz',
      'Bora',
      'Mert',
      'SuperLongTurkish',
    ]);
    expect(parsePlayerNamesInput(raw, 3)).toEqual(['Can', 'Deniz', 'Bora']);
    expect(parsePlayerNamesInput('   \n , ; ', 10)).toEqual([]);
    expect(parsePlayerNamesInput('Alice, Bob', 0)).toEqual([]);
  });

  it('computes balanced team split counts and enforces PLAYERS_PER_TEAM_MAX cap', () => {
    expect(computeTeamSplitCounts(0, 2)).toEqual([0, 0]);
    expect(computeTeamSplitCounts(7, 2)).toEqual([4, 3]);
    expect(computeTeamSplitCounts(7, 3)).toEqual([3, 2, 2]);
    expect(computeTeamSplitCounts(9, 4)).toEqual([3, 2, 2, 2]);
    expect(computeTeamSplitCounts(50, 2)).toEqual([PLAYERS_PER_TEAM_MAX, PLAYERS_PER_TEAM_MAX]);
  });

  it('distributes players deterministically with injected rng, balances sizes, and spreads remainders fairly', () => {
    const names = ['Ali', 'Ayşe', 'Can', 'Deniz', 'Ece', 'Fuat', 'Gül'];
    const runA = distributePlayersRandomly(names, 3, makeSeededRng(42));
    const runB = distributePlayersRandomly(names, 3, makeSeededRng(42));

    expect(runA).toEqual(runB);
    expect(runA).toHaveLength(3);
    expect(runA.flat().sort()).toEqual([...names].sort());
    expect(runA.map((team) => team.length).sort((a, b) => b - a)).toEqual([3, 2, 2]);

    // Remainder slot across different seeds should not always land on team 0
    const extraTeamIndices = new Set<number>();
    for (let seed = 1; seed <= 30; seed++) {
      const dist = distributePlayersRandomly(names, 3, makeSeededRng(seed));
      const largestIdx = dist.findIndex((t) => t.length === 3);
      if (largestIdx >= 0) extraTeamIndices.add(largestIdx);
    }
    expect(extraTeamIndices.size).toBeGreaterThan(1);
  });

  it('caps distributed players per team at PLAYERS_PER_TEAM_MAX', () => {
    const tooMany = Array.from({ length: 28 }, (_, i) => `P${i + 1}`);
    const teams = distributePlayersRandomly(tooMany, 2, makeSeededRng(7));
    expect(teams).toHaveLength(2);
    expect(teams[0]).toHaveLength(PLAYERS_PER_TEAM_MAX);
    expect(teams[1]).toHaveLength(PLAYERS_PER_TEAM_MAX);
  });
});

describe('HushWord v2.7 — cyclic describer fairness (scoring.ts + turn.ts)', () => {
  beforeEach(() => {
    gameState.teams = [
      createTeam('Alpha', ['Can', 'Ayşe', 'Mert']),
      createTeam('Beta', ['Zeynep', 'Ege']),
    ];
    gameState.currentTeamIndex = 0;
    gameState.turnDescriberIdx = null;
    gameState.currentRound = 1;
    gameState.totalRounds = 6;
    gameState.tabuPenalty = 1;
    gameState.turnHistory = [];
  });

  it('prevents any player from describing twice in a cycle before all teammates describe once, then resets for the next cycle', () => {
    const team0 = gameState.teams[0];

    // Turn 1 (Team 0): all 3 eligible -> user manually picks Ayşe (idx 1)
    expect(getEligibleDescriberIndices(team0)).toEqual([0, 1, 2]);
    expect(selectUpcomingDescriber(1, 0)).toBe(true);
    expect(getCurrentDescriber(0)?.name).toBe('Ayşe');

    // Lock describer & end Team 0 turn 1
    gameState.turnDescriberIdx = findNextEligibleDescriberIdx(team0, team0.nextDescriberIdx);
    gameState.turnHistory = [{ card: makeCard(1), type: 'correct' }];
    expect(advanceToNextTurn()).toBe('ready');

    // Advance Team 1 turn 1 cleanly
    gameState.turnDescriberIdx = 0;
    gameState.turnHistory = [{ card: makeCard(2), type: 'correct' }];
    expect(advanceToNextTurn()).toBe('ready');

    // Turn 2 (Team 0): only Can (0) and Mert (2) are eligible; Ayşe (1) is rejected
    expect(getEligibleDescriberIndices(team0)).toEqual([0, 2]);
    expect(selectUpcomingDescriber(1, 0)).toBe(false);
    expect(selectUpcomingDescriber(0, 0)).toBe(true);
    expect(getCurrentDescriber(0)?.name).toBe('Can');

    gameState.turnDescriberIdx = findNextEligibleDescriberIdx(team0, team0.nextDescriberIdx);
    gameState.turnHistory = [{ card: makeCard(3), type: 'correct' }];
    expect(advanceToNextTurn()).toBe('ready');

    // Advance Team 1 turn 2
    gameState.turnDescriberIdx = 0;
    gameState.turnHistory = [{ card: makeCard(4), type: 'correct' }];
    expect(advanceToNextTurn()).toBe('ready');

    // Turn 3 (Team 0): ONLY Mert (2) remains eligible (1 left -> picker inactive)
    expect(getEligibleDescriberIndices(team0)).toEqual([2]);
    expect(selectUpcomingDescriber(0, 0)).toBe(false);
    expect(selectUpcomingDescriber(1, 0)).toBe(false);
    expect(getCurrentDescriber(0)?.name).toBe('Mert');

    gameState.turnDescriberIdx = findNextEligibleDescriberIdx(team0, team0.nextDescriberIdx);
    gameState.turnHistory = [{ card: makeCard(5), type: 'correct' }];
    expect(advanceToNextTurn()).toBe('ready');

    // Advance Team 1 turn 3
    gameState.turnDescriberIdx = 0;
    gameState.turnHistory = [{ card: makeCard(6), type: 'correct' }];
    expect(advanceToNextTurn()).toBe('ready');

    // Cycle 2 begins: everyone has turns === 1 -> all 3 eligible again!
    expect(team0.players.map((p) => p.stats.turns)).toEqual([1, 1, 1]);
    expect(getEligibleDescriberIndices(team0)).toEqual([0, 1, 2]);
  });

  it('rejects selectUpcomingDescriber mid-turn or for out-of-range indices', () => {
    expect(selectUpcomingDescriber(-1, 0)).toBe(false);
    expect(selectUpcomingDescriber(3, 0)).toBe(false);

    gameState.turnDescriberIdx = 0;
    expect(selectUpcomingDescriber(1, 0)).toBe(false);
  });

  it('preserves default sequential rotation when no manual selection is made', () => {
    const team0 = gameState.teams[0];
    expect(findNextEligibleDescriberIdx(team0, 0)).toBe(0);
    team0.players[0].stats.turns = 1;
    expect(findNextEligibleDescriberIdx(team0, 1)).toBe(1);
    team0.players[1].stats.turns = 1;
    expect(findNextEligibleDescriberIdx(team0, 2)).toBe(2);
  });
});

describe('HushWord v2.7 — Ready screen describer picker & GameOver clip wrapper', () => {
  const originalDocument = globalThis.document;
  const originalTeams = gameState.teams;
  const originalTeamIdx = gameState.currentTeamIndex;
  const originalDescriberIdx = gameState.turnDescriberIdx;
  const originalLang = gameState.currentLanguage;

  afterEach(() => {
    Object.defineProperty(globalThis, 'document', {
      value: originalDocument,
      configurable: true,
      writable: true,
    });
    gameState.teams = originalTeams;
    gameState.currentTeamIndex = originalTeamIdx;
    gameState.turnDescriberIdx = originalDescriberIdx;
    gameState.currentLanguage = originalLang;
  });

  it('renders interactive describer picker when >=2 eligible players and disables it when 1 remains', () => {
    class MiniEl {
      tagName: string;
      id = '';
      className = '';
      private _textContent = '';
      disabled = false;
      title = '';
      dataset: Record<string, string> = {};
      children: MiniEl[] = [];
      attrs = new Map<string, string>();
      listeners = new Map<string, Array<(e: { stopPropagation: () => void }) => void>>();
      classList = {
        tokens: new Set<string>(),
        add: (...names: string[]) => names.forEach((n) => this.classList.tokens.add(n)),
        remove: (...names: string[]) => names.forEach((n) => this.classList.tokens.delete(n)),
        toggle: (name: string, force?: boolean) => {
          const next = force !== undefined ? force : !this.classList.tokens.has(name);
          if (next) this.classList.tokens.add(name);
          else this.classList.tokens.delete(name);
          return next;
        },
        contains: (name: string) => this.classList.tokens.has(name),
      };
      constructor(tag: string) {
        this.tagName = tag.toUpperCase();
      }
      get textContent(): string {
        if (this.children.length === 0) return this._textContent;
        return this._textContent + this.children.map((c) => c.textContent).join('');
      }
      set textContent(val: string) {
        this._textContent = String(val ?? '');
        this.children.length = 0;
      }
      setAttribute(k: string, v: string) {
        this.attrs.set(k, v);
      }
      getAttribute(k: string) {
        return this.attrs.get(k) ?? null;
      }
      toggleAttribute(k: string, force?: boolean) {
        const next = force !== undefined ? force : !this.attrs.has(k);
        if (next) this.attrs.set(k, '');
        else this.attrs.delete(k);
        return next;
      }
      appendChild(child: MiniEl) {
        this.children.push(child);
        return child;
      }
      append(...nodes: Array<MiniEl | string>) {
        nodes.forEach((n) => {
          if (typeof n !== 'string') this.children.push(n);
        });
      }
      addEventListener(type: string, cb: (e: { stopPropagation: () => void }) => void) {
        const arr = this.listeners.get(type) ?? [];
        arr.push(cb);
        this.listeners.set(type, arr);
      }
      click() {
        for (const cb of this.listeners.get('click') ?? []) {
          cb({ stopPropagation: () => {} });
        }
      }
    }

    const byId = new Map<string, MiniEl>();
    const reg = (id: string, tag = 'div') => {
      const el = new MiniEl(tag);
      el.id = id;
      byId.set(id, el);
      return el;
    };

    [
      ['ready-round-badge', 'span'],
      ['ready-team-name', 'h2'],
      ['ready-describer-badge', 'button'],
      ['ready-describer-text', 'span'],
      ['ready-describer-chevron', 'span'],
      ['describer-picker-menu', 'div'],
      ['describer-picker-title', 'div'],
      ['describer-picker-list', 'div'],
      ['ready-subtitle', 'p'],
      ['btn-start-turn-text', 'span'],
      ['ready-scoreboard', 'div'],
      ['btn-start-turn', 'button'],
    ].forEach(([id, tag]) => reg(id, tag));

    Object.defineProperty(globalThis, 'document', {
      value: {
        createElement: (tag: string) => new MiniEl(tag),
        createElementNS: (_ns: string, tag: string) => new MiniEl(tag),
        getElementById: (id: string) => byId.get(id) ?? null,
      },
      configurable: true,
      writable: true,
    });

    gameState.currentLanguage = 'en';
    const team = createTeam('Alpha', ['Can', 'Ayşe', 'Mert']);
    team.players[0].stats.turns = 1; // Can already described this cycle
    gameState.teams = [team, createTeam('Beta', ['Zeynep'])];
    gameState.currentTeamIndex = 0;
    gameState.turnDescriberIdx = null;

    renderReadyScreen();

    const badge = byId.get('ready-describer-badge')!;
    const chevron = byId.get('ready-describer-chevron')!;
    const list = byId.get('describer-picker-list')!;
    const describerText = byId.get('ready-describer-text')!;

    // Only Ayşe (idx 1) and Mert (idx 2) are eligible
    expect(badge.disabled).toBe(false);
    expect(badge.classList.contains('is-interactive')).toBe(true);
    expect(chevron.classList.contains('hidden')).toBe(false);
    expect(list.children).toHaveLength(2);
    expect(list.children.map((o) => o.dataset.playerIdx)).toEqual(['1', '2']);
    expect(describerText.textContent).toBe('Describer: Ayşe');

    // Selecting Mert updates team.nextDescriberIdx and #ready-describer-text
    list.children[1].click();
    expect(team.nextDescriberIdx).toBe(2);
    expect(describerText.textContent).toBe('Describer: Mert');

    // When only 1 eligible player remains, picker closes and badge becomes static
    team.players[1].stats.turns = 1;
    renderReadyScreen();
    expect(badge.disabled).toBe(true);
    expect(badge.classList.contains('is-interactive')).toBe(false);
    expect(chevron.classList.contains('hidden')).toBe(true);
    expect(list.children).toHaveLength(0);
    expect(describerText.textContent).toBe('Describer: Mert');
  });

  it('wraps GameOver player stats inside .gameover-players-body -> .gameover-players-clip -> .gameover-players-inner', () => {
    const elements: Array<{ className: string; children: unknown[] }> = [];
    const createNode = (tag: string) => {
      const node = {
        tagName: tag.toUpperCase(),
        id: '',
        type: '',
        className: '',
        textContent: '',
        dataset: {} as Record<string, string>,
        children: [] as unknown[],
        classList: {
          add: () => {},
          remove: () => {},
          toggle: () => true,
        },
        setAttribute: () => {},
        toggleAttribute: () => {},
        appendChild<T>(child: T): T {
          node.children.push(child);
          return child;
        },
        append: () => {},
        addEventListener: () => {},
      };
      elements.push(node);
      return node;
    };

    const byId = new Map<string, ReturnType<typeof createNode>>();
    [
      'gameover-emblem',
      'gameover-title',
      'gameover-winner-text',
      'lbl-final-scores',
      'gameover-scores',
      'gameover-best-describer',
      'lbl-best-describer-title',
      'best-describer-name',
      'best-describer-meta',
      'best-describer-score',
      'btn-restart-text',
    ].forEach((id) => {
      const n = createNode('div');
      n.id = id;
      byId.set(id, n);
    });

    Object.defineProperty(globalThis, 'document', {
      value: {
        createElement: createNode,
        createElementNS: (_ns: string, tag: string) => createNode(tag),
        getElementById: (id: string) => byId.get(id) ?? null,
      },
      configurable: true,
      writable: true,
    });

    gameState.teams = [createTeam('Alpha', ['Can']), createTeam('Beta', [])];
    renderGameOverScreen();

    const body = elements.find((el) => el.className === 'gameover-players-body');
    expect(body).toBeDefined();
    const clip = body!.children[0] as { className: string; children: Array<{ className: string }> };
    expect(clip.className).toBe('gameover-players-clip');
    expect(clip.children[0].className).toBe('gameover-players-inner');
  });
});

describe('HushWord v2.7 — Static CSS & HTML accordion clip hygiene', () => {
  it('uses Grid 0fr -> 1fr + *-clip (min-height: 0) across all 4 collapsibles with zero margin/padding/border/max-height jumps', () => {
    const controlsCss = readRepoFile('../src/styles/components/controls.css');
    const screensCss = readRepoFile('../src/styles/screens/screens.css');

    // 1. Game Settings (.settings-accordion-*)
    expect(indexHtml).toContain('class="settings-accordion-clip"');
    expect(extractCssBlock(controlsCss, '.settings-accordion-body')).toContain('grid-template-rows: 0fr');
    expect(extractCssBlock(controlsCss, '.settings-accordion-card.is-open .settings-accordion-body')).toContain('grid-template-rows: 1fr');
    expect(extractCssBlock(controlsCss, '.settings-accordion-clip')).toContain('min-height: 0');
    expect(extractCssBlock(controlsCss, '.settings-accordion-clip')).not.toMatch(/margin|padding|border/);
    const settingsInner = extractCssBlock(controlsCss, '.settings-accordion-inner');
    expect(settingsInner).toContain('margin-top:');
    expect(settingsInner).toContain('padding-top:');
    expect(settingsInner).toContain('border-top:');
    const settingsOpenInner = extractCssBlock(controlsCss, '.settings-accordion-card.is-open .settings-accordion-inner');
    expect(settingsOpenInner).not.toMatch(/margin|padding|border|max-height/);

    // 2. Team Cards (.team-card-*)
    expect(extractCssBlock(controlsCss, '.team-card-body')).toContain('grid-template-rows: 0fr');
    expect(extractCssBlock(controlsCss, '.team-card.is-open .team-card-body')).toContain('grid-template-rows: 1fr');
    expect(extractCssBlock(controlsCss, '.team-card-clip')).toContain('min-height: 0');
    expect(extractCssBlock(controlsCss, '.team-card-clip')).not.toMatch(/margin|padding|border/);
    const teamInner = extractCssBlock(controlsCss, '.team-card-inner');
    expect(teamInner).toContain('margin-top:');
    expect(teamInner).toContain('padding-top:');
    expect(teamInner).toContain('border-top:');
    const teamOpenInner = extractCssBlock(controlsCss, '.team-card.is-open .team-card-inner');
    expect(teamOpenInner).not.toMatch(/margin|padding|border|max-height/);

    // 3. Review Modal History Accordion (.history-accordion*)
    expect(extractCssBlock(screensCss, '.history-accordion')).toContain('grid-template-rows: 0fr');
    expect(extractCssBlock(screensCss, '.history-accordion')).not.toContain('max-height');
    expect(extractCssBlock(screensCss, '.history-item-card.expanded .history-accordion')).toContain('grid-template-rows: 1fr');
    expect(extractCssBlock(screensCss, '.history-item-card.expanded .history-accordion')).not.toMatch(/max-height|padding|margin|border/);
    expect(extractCssBlock(screensCss, '.history-accordion-clip')).toContain('min-height: 0');
    expect(extractCssBlock(screensCss, '.history-accordion-clip')).not.toMatch(/margin|padding|border/);
    const historyInner = extractCssBlock(screensCss, '.history-accordion-inner');
    expect(historyInner).toContain('padding:');
    expect(historyInner).toContain('border-top:');
    const historyExpandedInner = extractCssBlock(screensCss, '.history-item-card.expanded .history-accordion-inner');
    expect(historyExpandedInner).not.toMatch(/margin|padding|border|max-height/);

    // 4. Game Over Player Stats (.gameover-players-*)
    expect(extractCssBlock(screensCss, '.gameover-players-body')).toContain('grid-template-rows: 0fr');
    expect(extractCssBlock(screensCss, '.gameover-score-card.is-expanded .gameover-players-body')).toContain('grid-template-rows: 1fr');
    expect(extractCssBlock(screensCss, '.gameover-players-clip')).toContain('min-height: 0');
    expect(extractCssBlock(screensCss, '.gameover-players-clip')).not.toMatch(/margin|padding|border/);
    const gameOverInner = extractCssBlock(screensCss, '.gameover-players-inner');
    expect(gameOverInner).toContain('padding:');
    expect(gameOverInner).toContain('border-top:');
    const gameOverExpandedInner = extractCssBlock(screensCss, '.gameover-score-card.is-expanded .gameover-players-inner');
    expect(gameOverExpandedInner).not.toMatch(/margin|padding|border|max-height/);
  });
});
