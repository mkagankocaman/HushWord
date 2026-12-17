import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';
import { TRANSLATIONS } from '../src/i18n/translations';
import { createTeam, gameState } from '../src/state/gameState';
import { renderGameOverScreen } from '../src/ui/screens/gameover';
import { applyPlayLanguage, updatePlayStatsUI } from '../src/ui/screens/play';

function readStyleFile(relFromTests: string): string {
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

class FakeClassList {
  private readonly tokens = new Set<string>();
  private readonly sync: () => void;

  constructor(sync: () => void) {
    this.sync = sync;
  }

  setFromString(value: string): void {
    this.tokens.clear();
    for (const part of value.trim().split(/\s+/)) {
      if (part) this.tokens.add(part);
    }
  }

  toString(): string {
    return [...this.tokens].join(' ');
  }

  add(...names: string[]): void {
    for (const name of names) {
      if (name) this.tokens.add(name);
    }
    this.sync();
  }

  remove(...names: string[]): void {
    for (const name of names) {
      this.tokens.delete(name);
    }
    this.sync();
  }

  toggle(name: string, force?: boolean): boolean {
    const next = force !== undefined ? force : !this.tokens.has(name);
    if (next) this.tokens.add(name);
    else this.tokens.delete(name);
    this.sync();
    return next;
  }

  contains(name: string): boolean {
    return this.tokens.has(name);
  }
}

class FakeElement {
  readonly tagName: string;
  readonly children: FakeElement[] = [];
  readonly dataset: Record<string, string> = {};
  readonly attributes = new Map<string, string>();
  readonly listeners = new Map<string, Array<(event: { type: string }) => void>>();
  readonly classList: FakeClassList;

  private _className = '';
  private _textContent = '';

  constructor(tagName: string) {
    this.tagName = tagName.toUpperCase();
    this.classList = new FakeClassList(() => {
      this._className = this.classList.toString();
    });
  }

  get id(): string {
    return this.attributes.get('id') ?? '';
  }

  set id(value: string) {
    this.attributes.set('id', value);
  }

  get type(): string {
    return this.attributes.get('type') ?? '';
  }

  set type(value: string) {
    this.attributes.set('type', value);
  }

  get className(): string {
    return this._className;
  }

  set className(value: string) {
    this._className = value;
    this.classList.setFromString(value);
  }

  get textContent(): string {
    if (this.children.length === 0) return this._textContent;
    return this._textContent + this.children.map((c) => c.textContent).join('');
  }

  set textContent(value: string) {
    this._textContent = String(value ?? '');
    this.children.length = 0;
  }

  setAttribute(name: string, value: string): void {
    const str = String(value);
    this.attributes.set(name, str);
    if (name === 'class') {
      this.className = str;
    }
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }

  toggleAttribute(name: string, force?: boolean): boolean {
    const present = this.attributes.has(name);
    const next = force !== undefined ? force : !present;
    if (next) this.attributes.set(name, '');
    else this.attributes.delete(name);
    return next;
  }

  appendChild<T extends FakeElement>(child: T): T {
    this.children.push(child);
    return child;
  }

  append(...nodes: Array<FakeElement | string>): void {
    for (const node of nodes) {
      if (typeof node === 'string') {
        this._textContent += node;
      } else {
        this.children.push(node);
      }
    }
  }

  addEventListener(type: string, listener: (event: { type: string }) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  click(): void {
    for (const listener of this.listeners.get('click') ?? []) {
      listener({ type: 'click' });
    }
  }

  private matchesSelector(selector: string): boolean {
    if (selector.startsWith('#')) {
      return this.id === selector.slice(1);
    }
    if (selector.startsWith('.')) {
      return this.classList.contains(selector.slice(1));
    }
    return this.tagName === selector.toUpperCase();
  }

  querySelectorAll(selector: string): FakeElement[] {
    const matches: FakeElement[] = [];
    const visit = (node: FakeElement): void => {
      for (const child of node.children) {
        if (child.matchesSelector(selector)) matches.push(child);
        visit(child);
      }
    };
    visit(this);
    return matches;
  }

  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

function createGameOverFakeDocument() {
  const byId = new Map<string, FakeElement>();
  const register = (id: string, tag = 'div'): FakeElement => {
    const el = new FakeElement(tag);
    el.id = id;
    byId.set(id, el);
    return el;
  };

  register('gameover-emblem');
  register('gameover-title', 'h2');
  register('gameover-winner-text', 'p');
  register('lbl-final-scores');
  register('gameover-scores');
  register('gameover-best-describer');
  register('lbl-best-describer-title', 'span');
  register('best-describer-name', 'span');
  register('best-describer-meta', 'span');
  register('best-describer-score', 'span');
  register('btn-restart-text', 'span');

  const doc = {
    createElement(tag: string) {
      return new FakeElement(tag);
    },
    createElementNS(_ns: string, tag: string) {
      return new FakeElement(tag);
    },
    getElementById(id: string) {
      return byId.get(id) ?? null;
    },
  };

  return { doc, byId };
}

describe('HushWord v2.5 UI & i18n acceptance contracts', () => {
  describe('R2 — Mixed-case action button labels & TR/EN parity', () => {
    it('keeps 100% key and value-type parity across TR and EN dictionaries', () => {
      const trKeys = Object.keys(TRANSLATIONS.tr).sort();
      const enKeys = Object.keys(TRANSLATIONS.en).sort();

      expect(trKeys).toEqual(enKeys);
      for (const key of trKeys as Array<keyof typeof TRANSLATIONS.en>) {
        expect(typeof TRANSLATIONS.tr[key]).toBe(typeof TRANSLATIONS.en[key]);
      }
    });

    it('uses mixed-case button labels for TR and EN', () => {
      expect(TRANSLATIONS.tr.forbiddenBtn(0)).toBe('Yasak 0');
      expect(TRANSLATIONS.tr.forbiddenBtn(1)).toBe('Yasak -1');
      expect(TRANSLATIONS.tr.forbiddenBtn(2)).toBe('Yasak -2');
      expect(TRANSLATIONS.tr.passBtn(Infinity)).toBe('Pas ∞');
      expect(TRANSLATIONS.tr.passBtn(3)).toBe('Pas 3');
      expect(TRANSLATIONS.tr.passBtn(0)).toBe('Pas 0');
      expect(TRANSLATIONS.tr.correctBtn).toBe('Doğru +1');

      expect(TRANSLATIONS.en.forbiddenBtn(0)).toBe('Forbidden 0');
      expect(TRANSLATIONS.en.forbiddenBtn(1)).toBe('Forbidden -1');
      expect(TRANSLATIONS.en.forbiddenBtn(2)).toBe('Forbidden -2');
      expect(TRANSLATIONS.en.passBtn(Infinity)).toBe('Pass ∞');
      expect(TRANSLATIONS.en.passBtn(3)).toBe('Pass 3');
      expect(TRANSLATIONS.en.passBtn(0)).toBe('Pass 0');
      expect(TRANSLATIONS.en.correctBtn).toBe('Correct +1');
    });
  });

  describe('R1 — Unified Play top console & circular Tabletop Token contracts', () => {
    it('updates #screen-play markup in index.html while preserving all required JS hook IDs', () => {
      const playMatch = indexHtml.match(/<section id="screen-play"[\s\S]*?<\/section>/);
      expect(playMatch).not.toBeNull();
      const playHtml = playMatch![0];

      // Unified top console & turn stats strip
      expect(playHtml).toContain('<header class="play-top-console">');
      expect(playHtml).toContain('class="play-header-row"');
      expect(playHtml).toContain('class="turn-stats-strip"');
      expect(playHtml).toContain('class="stat-cell stat-cell-correct"');
      expect(playHtml).toContain('class="stat-cell stat-cell-forbidden"');
      expect(playHtml).toContain('class="stat-cell stat-cell-pass"');

      // Legacy play header & stat chip markup removed
      expect(playHtml).not.toContain('play-header-bar');
      expect(playHtml).not.toContain('turn-stats-grid');
      expect(playHtml).not.toContain('stat-chip');

      // Circular Tabletop Token action buttons (without static English aria-labels)
      expect(playHtml).toContain('id="btn-tabu" class="action-token action-token--tabu"');
      expect(playHtml).toContain('id="btn-pass" class="action-token action-token--pass"');
      expect(playHtml).toContain('id="btn-correct" class="action-token action-token--correct"');
      expect(playHtml).toContain('class="action-token-disc"');
      expect(playHtml).toContain('class="action-token-icon" data-icon="x"');
      expect(playHtml).toContain('class="action-token-icon" data-icon="skipForward"');
      expect(playHtml).toContain('class="action-token-icon" data-icon="check"');
      expect(playHtml).not.toMatch(/id="btn-(?:tabu|pass|correct)"[^>]*aria-label=/);
      expect(playHtml).not.toContain('btn-action-icon');
      expect(playHtml).not.toContain('btn-action-label');
      expect(playHtml).not.toContain('data-icon="xCircle"');

      // All preserved DOM IDs remain intact
      for (const requiredId of [
        'play-team-info',
        'play-team-badge',
        'play-team-name',
        'play-describer-row',
        'play-describer-name',
        'btn-pause',
        'btn-finish-turn',
        'btn-finish-turn-text',
        'timer-box',
        'timer-border',
        'timer-icon',
        'play-timer',
        'lbl-stat-correct',
        'stat-correct',
        'lbl-stat-tabu',
        'stat-tabu',
        'lbl-stat-pass',
        'stat-pass',
        'card-container',
        'play-swipe-hint',
        'btn-tabu',
        'label-tabu-btn',
        'btn-pass',
        'label-pass-btn',
        'btn-correct',
        'label-correct-btn',
      ]) {
        expect(playHtml).toContain(`id="${requiredId}"`);
      }
    });

    it('defines unified top console & circular token CSS rules in screens.css and controls.css', () => {
      const screensCss = readStyleFile('../src/styles/screens/screens.css');
      const controlsCss = readStyleFile('../src/styles/components/controls.css');

      expect(screensCss).toContain('.play-top-console');
      expect(screensCss).toContain('.play-header-row');
      expect(screensCss).toContain('.turn-stats-strip');
      expect(screensCss).toContain('.stat-cell + .stat-cell::before');
      expect(screensCss).toContain('.stat-dot');
      expect(screensCss).not.toContain('.play-header-bar');
      expect(screensCss).not.toContain('.turn-stats-grid');
      expect(screensCss).not.toContain('.stat-chip');

      expect(controlsCss).toContain('.action-token');
      expect(controlsCss).toContain('.action-token-disc');
      expect(controlsCss).toContain('.action-token--tabu');
      expect(controlsCss).toContain('.action-token--pass');
      expect(controlsCss).toContain('.action-token--correct');
      expect(controlsCss).toContain('.action-token--pass.is-exhausted');
      expect(controlsCss).toContain('@media (max-height: 660px)');
      expect(controlsCss).not.toContain('.btn-action ');
      expect(controlsCss).not.toContain('.btn-tabu');
      expect(controlsCss).not.toContain('.btn-pass');
      expect(controlsCss).not.toContain('.btn-correct');
    });

    it('updates mixed-case token labels and exhausted pass state via play screen helpers', () => {
      const originalDocument = globalThis.document;
      const originalLang = gameState.currentLanguage;
      const originalPenalty = gameState.tabuPenalty;
      const originalPassLimit = gameState.passLimit;
      const originalPassesLeft = gameState.turnPassesLeft;
      const originalStats = { ...gameState.turnStats };

      try {
        const byId = new Map<string, FakeElement>();
        for (const [id, tag] of [
          ['lbl-stat-correct', 'span'],
          ['lbl-stat-tabu', 'span'],
          ['lbl-stat-pass', 'span'],
          ['stat-correct', 'span'],
          ['stat-tabu', 'span'],
          ['stat-pass', 'span'],
          ['label-tabu-btn', 'span'],
          ['label-pass-btn', 'span'],
          ['label-correct-btn', 'span'],
          ['play-swipe-hint', 'div'],
          ['btn-finish-turn', 'button'],
          ['btn-finish-turn-text', 'span'],
          ['btn-pause', 'button'],
          ['btn-pass', 'button'],
        ] as const) {
          const el = new FakeElement(tag);
          el.id = id;
          byId.set(id, el);
        }

        Object.defineProperty(globalThis, 'document', {
          value: {
            getElementById: (id: string) => byId.get(id) ?? null,
          },
          configurable: true,
          writable: true,
        });

        gameState.tabuPenalty = 1;
        gameState.passLimit = 3;
        gameState.turnPassesLeft = 3;
        gameState.turnStats = { correct: 2, tabu: 1 };

        gameState.currentLanguage = 'en';
        applyPlayLanguage();
        updatePlayStatsUI();
        expect(byId.get('label-tabu-btn')!.textContent).toBe('Forbidden -1');
        expect(byId.get('label-pass-btn')!.textContent).toBe('Pass 3');
        expect(byId.get('label-correct-btn')!.textContent).toBe('Correct +1');
        expect(byId.get('stat-correct')!.textContent).toBe('2');
        expect(byId.get('stat-tabu')!.textContent).toBe('1');
        expect(byId.get('stat-pass')!.textContent).toBe('3');
        expect(byId.get('btn-pass')!.classList.contains('is-exhausted')).toBe(false);
        expect(byId.get('btn-pass')!.getAttribute('aria-disabled')).toBe('false');

        gameState.turnPassesLeft = 0;
        gameState.currentLanguage = 'tr';
        applyPlayLanguage();
        updatePlayStatsUI();
        expect(byId.get('label-tabu-btn')!.textContent).toBe('Yasak -1');
        expect(byId.get('label-pass-btn')!.textContent).toBe('Pas 0');
        expect(byId.get('label-correct-btn')!.textContent).toBe('Doğru +1');
        expect(byId.get('stat-pass')!.textContent).toBe('0');
        expect(byId.get('btn-pass')!.classList.contains('is-exhausted')).toBe(true);
        expect(byId.get('btn-pass')!.getAttribute('aria-disabled')).toBe('true');
      } finally {
        Object.defineProperty(globalThis, 'document', {
          value: originalDocument,
          configurable: true,
          writable: true,
        });
        gameState.currentLanguage = originalLang;
        gameState.tabuPenalty = originalPenalty;
        gameState.passLimit = originalPassLimit;
        gameState.turnPassesLeft = originalPassesLeft;
        gameState.turnStats = originalStats;
      }
    });
  });

  describe('R3 — Full-area clickable Game Over score cards', () => {
    const originalDocument = globalThis.document;
    const originalLanguage = gameState.currentLanguage;
    const originalTeams = gameState.teams;
    const originalPenalty = gameState.tabuPenalty;

    beforeEach(() => {
      gameState.currentLanguage = 'en';
      gameState.tabuPenalty = 1;
    });

    afterEach(() => {
      Object.defineProperty(globalThis, 'document', {
        value: originalDocument,
        configurable: true,
        writable: true,
      });
      gameState.currentLanguage = originalLanguage;
      gameState.teams = originalTeams;
      gameState.tabuPenalty = originalPenalty;
    });

    it('renders full-area button trigger for teams with players and static div for 0-player teams', () => {
      const { doc, byId } = createGameOverFakeDocument();
      Object.defineProperty(globalThis, 'document', {
        value: doc,
        configurable: true,
        writable: true,
      });

      const t0 = createTeam('Alpha', ['Alice', 'Bob']);
      t0.score = 12;
      t0.players[0].stats = { correct: 8, tabu: 1, pass: 1, turns: 1 };
      t0.players[1].stats = { correct: 5, tabu: 0, pass: 2, turns: 1 };

      const t1 = createTeam('Beta', []);
      t1.score = 9;

      const t2 = createTeam('Gamma', ['Can']);
      t2.score = 6;
      t2.players[0].stats = { correct: 6, tabu: 0, pass: 0, turns: 1 };

      gameState.teams = [t0, t1, t2];

      renderGameOverScreen();

      const scoresContainer = byId.get('gameover-scores')!;
      expect(scoresContainer.children).toHaveLength(3);
      expect(scoresContainer.querySelectorAll('.gameover-players-toggle')).toHaveLength(0);

      // Card 0: 2 players -> full-area clickable <button>
      const card0 = scoresContainer.children[0];
      const trigger0 = card0.querySelector('.gameover-score-trigger');
      expect(trigger0).not.toBeNull();
      expect(trigger0!.tagName).toBe('BUTTON');
      expect(trigger0!.type).toBe('button');
      expect(trigger0!.classList.contains('gameover-score-row')).toBe(true);
      expect(trigger0!.getAttribute('aria-expanded')).toBe('false');
      expect(trigger0!.getAttribute('aria-controls')).toBe('gameover-players-0');
      expect(trigger0!.querySelector('.gameover-players-subtitle')?.textContent).toBe('2 players');
      expect(trigger0!.querySelector('.gameover-players-chevron')).not.toBeNull();

      const body0 = card0.querySelector('#gameover-players-0');
      expect(body0).not.toBeNull();
      expect(body0!.getAttribute('aria-hidden')).toBe('true');
      expect(body0!.hasAttribute('inert')).toBe(true);
      expect(body0!.querySelectorAll('.gameover-player-row')).toHaveLength(2);

      // Clicking trigger toggles expanded state & attributes
      trigger0!.click();
      expect(card0.classList.contains('is-expanded')).toBe(true);
      expect(trigger0!.getAttribute('aria-expanded')).toBe('true');
      expect(body0!.getAttribute('aria-hidden')).toBe('false');
      expect(body0!.hasAttribute('inert')).toBe(false);

      trigger0!.click();
      expect(card0.classList.contains('is-expanded')).toBe(false);
      expect(trigger0!.getAttribute('aria-expanded')).toBe('false');
      expect(body0!.getAttribute('aria-hidden')).toBe('true');
      expect(body0!.hasAttribute('inert')).toBe(true);

      // Card 1: 0 players -> static <div> without trigger/subtitle/chevron/body
      const card1 = scoresContainer.children[1];
      const row1 = card1.querySelector('.gameover-score-row');
      expect(row1).not.toBeNull();
      expect(row1!.tagName).toBe('DIV');
      expect(row1!.classList.contains('gameover-score-trigger')).toBe(false);
      expect(row1!.getAttribute('aria-expanded')).toBeNull();
      expect(card1.querySelector('.gameover-players-subtitle')).toBeNull();
      expect(card1.querySelector('.gameover-players-chevron')).toBeNull();
      expect(card1.querySelector('.gameover-players-body')).toBeNull();

      // Card 2: 1 player -> singular subtitle & clickable trigger
      const card2 = scoresContainer.children[2];
      const trigger2 = card2.querySelector('.gameover-score-trigger');
      expect(trigger2).not.toBeNull();
      expect(trigger2!.querySelector('.gameover-players-subtitle')?.textContent).toBe('1 player');
      expect(card2.querySelector('#gameover-players-2')).not.toBeNull();

      // Re-render in Turkish and check localized player subtitle
      gameState.currentLanguage = 'tr';
      renderGameOverScreen();
      expect(
        scoresContainer.children[0].querySelector('.gameover-players-subtitle')?.textContent,
      ).toBe('2 oyuncu');
    });

    it('updates Game Over CSS rules in screens.css', () => {
      const screensCss = readStyleFile('../src/styles/screens/screens.css');
      expect(screensCss).toContain('.gameover-score-trigger');
      expect(screensCss).toContain('.gameover-team-text');
      expect(screensCss).toContain('.gameover-players-subtitle');
      expect(screensCss).not.toContain('.gameover-players-toggle');
    });
  });
});
