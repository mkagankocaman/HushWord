import { beforeEach, describe, expect, it } from 'vitest';
import { isDefaultTeamName } from '../src/i18n/translations';
import {
  LEGACY_STORAGE_KEYS,
  STORAGE_KEYS,
  loadSavedSettings,
  resolveTeamName,
  sanitizePlayerNames,
  saveSettings,
} from '../src/state/storage';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('storage & N-team settings migration', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  });

  it('recognizes built-in default team names across 4 slots and legacy v1 defaults', () => {
    expect(isDefaultTeamName('', 0)).toBe(true);
    expect(isDefaultTeamName('1. Takım', 0)).toBe(true);
    expect(isDefaultTeamName('Team 1', 0)).toBe(true);
    expect(isDefaultTeamName('Kırmızı Takım', 0)).toBe(true);
    expect(isDefaultTeamName('Red Team', 0)).toBe(true);
    expect(isDefaultTeamName('Mavi Takım', 1)).toBe(true);
    expect(isDefaultTeamName('Blue Team', 1)).toBe(true);
    expect(isDefaultTeamName('3. Takım', 2)).toBe(true);
    expect(isDefaultTeamName('Team 4', 3)).toBe(true);

    // Custom names and wrong-slot names are not treated as default
    expect(isDefaultTeamName('Aslanlar', 0)).toBe(false);
    expect(isDefaultTeamName('Red Team', 2)).toBe(false);
    expect(isDefaultTeamName('Team 2', 0)).toBe(false);
  });

  it('returns 4 normalized default team slots when storage is empty', () => {
    const trSettings = loadSavedSettings('tr');
    expect(trSettings.teamCount).toBe(2);
    expect(trSettings.teams).toEqual([
      { name: '1. Takım', players: [] },
      { name: '2. Takım', players: [] },
      { name: '3. Takım', players: [] },
      { name: '4. Takım', players: [] },
    ]);

    const enSettings = loadSavedSettings('en');
    expect(enSettings.teams.map((t) => t.name)).toEqual(['Team 1', 'Team 2', 'Team 3', 'Team 4']);
  });

  it('migrates legacy team1/team2 settings (and taboo_game_settings key) into 4-slot teams array', () => {
    localStorage.setItem(
      LEGACY_STORAGE_KEYS.SETTINGS,
      JSON.stringify({
        team1: 'Kırmızı Takım',
        team2: 'Gece Kuşları',
        time: 90,
        rounds: 'infinity',
        tabuPenalty: 2,
        passLimit: 5,
      }),
    );

    const loaded = loadSavedSettings('en');
    expect(loaded.teamCount).toBe(2);
    expect(loaded.teams[0]).toEqual({ name: 'Team 1', players: [] });
    expect(loaded.teams[1]).toEqual({ name: 'Gece Kuşları', players: [] });
    expect(loaded.teams[2]).toEqual({ name: 'Team 3', players: [] });
    expect(loaded.teams[3]).toEqual({ name: 'Team 4', players: [] });
    expect(loaded.timeSliderValue).toBe(90);
    expect(loaded.roundsSliderValue).toBe(21);
    expect(loaded.tabuPenalty).toBe(2);
    expect(loaded.passSliderValue).toBe(5);

    // Legacy key migrated to hushword_game_settings
    expect(localStorage.getItem(STORAGE_KEYS.SETTINGS)).not.toBeNull();
    expect(localStorage.getItem(LEGACY_STORAGE_KEYS.SETTINGS)).toBeNull();
  });

  it('persists and loads 2-4 teams with sanitized player rosters', () => {
    saveSettings({
      teamCount: 3,
      teams: [
        { name: 'Kartallar', players: ['  Ayşe  ', '', 'Mehmet'] },
        { name: '2. Takım', players: ['Can'] },
        { name: 'Yıldızlar', players: ['Ece', 'Burak'] },
        { name: 'Dördüncü', players: ['Zeynep'] },
      ],
      time: 60,
      rounds: 4,
      tabuPenalty: 1,
      passLimit: 3,
    });

    const loadedEn = loadSavedSettings('en');
    expect(loadedEn.teamCount).toBe(3);
    expect(loadedEn.teams).toEqual([
      { name: 'Kartallar', players: ['Ayşe', 'Mehmet'] },
      { name: 'Team 2', players: ['Can'] },
      { name: 'Yıldızlar', players: ['Ece', 'Burak'] },
      { name: 'Dördüncü', players: ['Zeynep'] },
    ]);
  });

  it('sanitizes player names (trim, 16-char cap, drop empties, max 10 players) and clamps teamCount', () => {
    const raw = [
      '  Alice  ',
      '',
      '   ',
      123,
      'VeryLongPlayerNameExceedingSixteen',
      'P3',
      'P4',
      'P5',
      'P6',
      'P7',
      'P8',
      'P9',
      'P10',
      'P11',
      'P12',
    ];
    const sanitized = sanitizePlayerNames(raw);
    expect(sanitized).toHaveLength(10);
    expect(sanitized[0]).toBe('Alice');
    expect(sanitized[1]).toBe('VeryLongPlayerNa');
    expect(sanitized[9]).toBe('P10');

    expect(resolveTeamName('  A very long custom team name over twenty chars ', 0, 'tr')).toBe(
      'A very long custom t',
    );

    saveSettings({
      teamCount: 99,
      teams: [{ name: 'A', players: [] }],
    });
    expect(loadSavedSettings('tr').teamCount).toBe(4);
  });
});
