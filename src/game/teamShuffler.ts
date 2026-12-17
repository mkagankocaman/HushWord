import { PLAYERS_PER_TEAM_MAX, TEAM_COUNT_MAX, TEAM_COUNT_MIN } from '../types';

const PLAYER_NAME_MAX_LENGTH = 16;

function clampTeamCount(teamCount: number): number {
  if (!Number.isFinite(teamCount)) return TEAM_COUNT_MIN;
  return Math.max(TEAM_COUNT_MIN, Math.min(TEAM_COUNT_MAX, Math.floor(teamCount)));
}

function fisherYatesShuffle<T>(items: T[], rng: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const rawRand = rng();
    const safeRand = Number.isFinite(rawRand)
      ? Math.min(0.999999999999, Math.max(0, rawRand))
      : 0;
    const j = Math.floor(safeRand * (i + 1));
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}

/**
 * Parses a newline-, comma-, or semicolon-delimited player name string into
 * trimmed, 16-char-clamped non-empty names capped at `maxPlayers`.
 */
export function parsePlayerNamesInput(
  rawText: string,
  maxPlayers = Infinity,
): string[] {
  const cap =
    maxPlayers === Infinity
      ? Infinity
      : Number.isFinite(maxPlayers)
        ? Math.max(0, Math.floor(maxPlayers))
        : 0;

  if (cap === 0 || !rawText) return [];

  const parts = rawText.split(/[\r\n,;]+/);
  const result: string[] = [];

  for (const part of parts) {
    if (result.length >= cap) break;
    const trimmed = part.trim().slice(0, PLAYER_NAME_MAX_LENGTH);
    if (trimmed) {
      result.push(trimmed);
    }
  }

  return result;
}

/**
 * Computes balanced per-team player counts for `playerCount` across
 * `teamCount` (clamped to [2, 4]), capped at `PLAYERS_PER_TEAM_MAX` (10) per team.
 */
export function computeTeamSplitCounts(playerCount: number, teamCount: number): number[] {
  const safeTeams = clampTeamCount(teamCount);
  const maxTotal = safeTeams * PLAYERS_PER_TEAM_MAX;
  const safePlayers = Number.isFinite(playerCount)
    ? Math.max(0, Math.min(maxTotal, Math.floor(playerCount)))
    : 0;

  const base = Math.floor(safePlayers / safeTeams);
  const remainder = safePlayers % safeTeams;
  const counts: number[] = [];

  for (let i = 0; i < safeTeams; i++) {
    counts.push(Math.min(PLAYERS_PER_TEAM_MAX, base + (i < remainder ? 1 : 0)));
  }

  return counts;
}

/**
 * Randomly distributes sanitized player names across `teamCount` teams using
 * unbiased Fisher-Yates shuffles for both player order and team slot order
 * (so remainder players do not consistently land on Team 1).
 */
export function distributePlayersRandomly(
  names: readonly string[],
  teamCount: number,
  rng: () => number = Math.random,
): string[][] {
  const safeTeams = clampTeamCount(teamCount);
  const teams: string[][] = Array.from({ length: safeTeams }, () => []);

  const sanitized: string[] = [];
  for (const raw of names) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim().slice(0, PLAYER_NAME_MAX_LENGTH);
    if (trimmed) sanitized.push(trimmed);
  }

  if (sanitized.length === 0) return teams;

  const shuffledNames = fisherYatesShuffle([...sanitized], rng);
  const teamSlots = fisherYatesShuffle(
    Array.from({ length: safeTeams }, (_, idx) => idx),
    rng,
  );

  const maxTotal = safeTeams * PLAYERS_PER_TEAM_MAX;
  const assignLimit = Math.min(shuffledNames.length, maxTotal);

  for (let i = 0; i < assignLimit; i++) {
    const slot = teamSlots[i % safeTeams];
    if (teams[slot].length < PLAYERS_PER_TEAM_MAX) {
      teams[slot].push(shuffledNames[i]);
    }
  }

  return teams;
}
