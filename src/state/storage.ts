import {
  PLAYERS_PER_TEAM_MAX,
  TEAM_COUNT_MAX,
  TEAM_COUNT_MIN,
  type Language,
  type SavedSettings,
  type SavedTeamConfig,
} from '../types';
import { TRANSLATIONS, isDefaultTeamName } from '../i18n/translations';

export const STORAGE_KEYS = {
  LANGUAGE: 'hushword_language',
  SETTINGS: 'hushword_game_settings',
  PLAYED_CARDS_PREFIX: 'hushword_played_card_ids_',
  SOUND_ENABLED: 'hushword_sound_enabled',
  HAPTICS_ENABLED: 'hushword_haptics_enabled',
} as const;

export const LEGACY_STORAGE_KEYS = {
  LANGUAGE: 'taboo_language',
  SETTINGS: 'taboo_game_settings',
  PLAYED_CARDS_PREFIX: 'taboo_played_card_ids_',
  SOUND_ENABLED: 'taboo_sound_enabled',
  HAPTICS_ENABLED: 'taboo_haptics_enabled',
} as const;

export function readStorageWithMigration(newKey: string, legacyKey?: string): string | null {
  try {
    const current = localStorage.getItem(newKey);
    if (current !== null) return current;
    if (legacyKey) {
      const legacy = localStorage.getItem(legacyKey);
      if (legacy !== null) {
        localStorage.setItem(newKey, legacy);
        localStorage.removeItem(legacyKey);
        return legacy;
      }
    }
  } catch {
    // Ignore storage access errors in private browsing / restricted webviews
  }
  return null;
}

export function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore quota / restricted storage errors
  }
}

export function removeStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore restricted storage errors
  }
}

export function getSavedLanguage(): Language | null {
  const saved = readStorageWithMigration(STORAGE_KEYS.LANGUAGE, LEGACY_STORAGE_KEYS.LANGUAGE);
  return saved === 'tr' || saved === 'en' ? saved : null;
}

export function saveLanguage(lang: Language): void {
  writeStorage(STORAGE_KEYS.LANGUAGE, lang);
}

/**
 * Resolves a stored or entered team name against the active language:
 * - Empty or legacy/current default names map to the active language's default ("1. Takım" / "Team 1").
 * - Custom user-entered names are preserved (trimmed & capped to 20 chars).
 */
export function resolveTeamName(rawName: string | undefined, teamIndex: number, lang: Language): string {
  const defaultName = TRANSLATIONS[lang].teamDefaultName(teamIndex + 1);
  if (typeof rawName !== 'string') return defaultName;
  const trimmed = rawName.trim().slice(0, 20);
  if (!trimmed || isDefaultTeamName(trimmed, teamIndex)) {
    return defaultName;
  }
  return trimmed;
}

/**
 * Sanitizes an arbitrary player-name list: trims, caps each name at 16 chars,
 * drops empty entries, and caps the roster length at PLAYERS_PER_TEAM_MAX (10).
 */
export function sanitizePlayerNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: string[] = [];
  for (const item of raw) {
    if (cleaned.length >= PLAYERS_PER_TEAM_MAX) break;
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 16);
    if (trimmed) cleaned.push(trimmed);
  }
  return cleaned;
}

export interface NormalizedSettings {
  teamCount: number;
  teams: SavedTeamConfig[];
  timeSliderValue: number; // 15..135 (135 = infinity)
  roundsSliderValue: number; // 1..21 (21 = infinity)
  tabuPenalty: number; // 0..10
  passSliderValue: number; // 0..11 (11 = infinity)
}

function buildDefaultTeamSlots(lang: Language): SavedTeamConfig[] {
  const slots: SavedTeamConfig[] = [];
  for (let i = 0; i < TEAM_COUNT_MAX; i++) {
    slots.push({
      name: TRANSLATIONS[lang].teamDefaultName(i + 1),
      players: [],
    });
  }
  return slots;
}

export function loadSavedSettings(lang: Language): NormalizedSettings {
  const defaults: NormalizedSettings = {
    teamCount: TEAM_COUNT_MIN,
    teams: buildDefaultTeamSlots(lang),
    timeSliderValue: 60,
    roundsSliderValue: 3,
    tabuPenalty: 1,
    passSliderValue: 3,
  };

  try {
    const saved = readStorageWithMigration(STORAGE_KEYS.SETTINGS, LEGACY_STORAGE_KEYS.SETTINGS);
    if (!saved) return defaults;
    const parsed: unknown = JSON.parse(saved);
    if (!parsed || typeof parsed !== 'object') return defaults;

    const s = parsed as SavedSettings;
    const result: NormalizedSettings = {
      ...defaults,
      teams: buildDefaultTeamSlots(lang),
    };

    if (Array.isArray(s.teams) && s.teams.length > 0) {
      const rawCount = s.teamCount !== undefined ? Number(s.teamCount) : s.teams.length;
      if (Number.isFinite(rawCount)) {
        result.teamCount = Math.max(TEAM_COUNT_MIN, Math.min(TEAM_COUNT_MAX, Math.round(rawCount)));
      }
      for (let i = 0; i < TEAM_COUNT_MAX; i++) {
        const entry = s.teams[i];
        if (entry && typeof entry === 'object') {
          result.teams[i] = {
            name: resolveTeamName(entry.name, i, lang),
            players: sanitizePlayerNames(entry.players),
          };
        }
      }
    } else {
      // Automatic migration from legacy v1/v2 `team1` / `team2` format
      result.teamCount = TEAM_COUNT_MIN;
      result.teams[0] = {
        name: resolveTeamName(s.team1, 0, lang),
        players: [],
      };
      result.teams[1] = {
        name: resolveTeamName(s.team2, 1, lang),
        players: [],
      };
    }

    if (s.time !== undefined) {
      if (s.time === 'infinity' || s.time === Infinity) {
        result.timeSliderValue = 135;
      } else {
        const parsedTime = Number(s.time);
        if (Number.isFinite(parsedTime)) {
          result.timeSliderValue = Math.max(15, Math.min(135, Math.round(parsedTime / 15) * 15));
        }
      }
    }

    if (s.rounds !== undefined) {
      if (s.rounds === 'infinity' || s.rounds === Infinity) {
        result.roundsSliderValue = 21;
      } else {
        const parsedRounds = Number(s.rounds);
        if (Number.isFinite(parsedRounds)) {
          result.roundsSliderValue = Math.max(1, Math.min(21, Math.round(parsedRounds)));
        }
      }
    }

    if (s.tabuPenalty !== undefined) {
      const parsedPenalty = Number(s.tabuPenalty);
      if (Number.isFinite(parsedPenalty)) {
        result.tabuPenalty = Math.max(0, Math.min(10, Math.round(parsedPenalty)));
      }
    }

    if (s.passLimit !== undefined) {
      if (s.passLimit === 'infinity' || s.passLimit === Infinity) {
        result.passSliderValue = 11;
      } else {
        const parsedPass = Number(s.passLimit);
        if (Number.isFinite(parsedPass)) {
          result.passSliderValue = Math.max(0, Math.min(11, Math.round(parsedPass)));
        }
      }
    }

    return result;
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: SavedSettings): void {
  writeStorage(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
}

export function loadPlayedCardIds(lang: Language): Set<number> {
  const storageKey = STORAGE_KEYS.PLAYED_CARDS_PREFIX + lang;
  const legacyKey = LEGACY_STORAGE_KEYS.PLAYED_CARDS_PREFIX + lang;
  try {
    const saved = readStorageWithMigration(storageKey, legacyKey);
    const parsed: unknown = saved ? JSON.parse(saved) : null;
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((id): id is number => typeof id === 'number' && Number.isInteger(id)));
    }
  } catch {
    // Ignore malformed persisted arrays
  }
  return new Set<number>();
}

export function savePlayedCardIds(lang: Language, ids: ReadonlySet<number>): void {
  const storageKey = STORAGE_KEYS.PLAYED_CARDS_PREFIX + lang;
  writeStorage(storageKey, JSON.stringify([...ids]));
}

export function clearPlayedCardIds(lang: Language): void {
  removeStorage(STORAGE_KEYS.PLAYED_CARDS_PREFIX + lang);
  removeStorage(LEGACY_STORAGE_KEYS.PLAYED_CARDS_PREFIX + lang);
}
