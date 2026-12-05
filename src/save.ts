import { CHARACTERS, CHARACTER_BY_ID } from './config';

export const SAVE_KEY = 'crossy-road-save-v1';
export const WELCOME_COINS = 20;

export interface SaveData {
  coins: number;
  best: number;
  character: string;
  unlocked: string[];
  topScores: number[];
  runs: number;
  totalRows: number;
  totalCoins: number;
}

export function defaultSave(): SaveData {
  return {
    coins: WELCOME_COINS,
    best: 0,
    character: 'chicken',
    unlocked: ['chicken'],
    topScores: [],
    runs: 0,
    totalRows: 0,
    totalCoins: 0,
  };
}

/** Parse and normalize a stored save. Kept pure for tests. */
export function parseSave(raw: string | null): SaveData {
  if (!raw) return defaultSave();
  try {
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const save = defaultSave();
    save.coins = Number.isFinite(parsed.coins) ? Math.max(0, Math.floor(parsed.coins!)) : WELCOME_COINS;
    save.unlocked = ['chicken'];
    if (Array.isArray(parsed.unlocked)) {
      for (const id of parsed.unlocked) {
        if (typeof id === 'string' && CHARACTER_BY_ID.has(id)) save.unlocked.push(id);
      }
    }
    save.unlocked = [...new Set(save.unlocked)];
    save.character = typeof parsed.character === 'string' && save.unlocked.includes(parsed.character)
      ? parsed.character
      : 'chicken';

    const topScores: number[] = [];
    if (Array.isArray(parsed.topScores)) {
      for (const score of parsed.topScores) {
        if (Number.isFinite(score) && score > 0) topScores.push(Math.floor(score));
      }
    }
    const legacyBest = Number.isFinite(parsed.best) ? Math.max(0, Math.floor(parsed.best!)) : 0;
    if (legacyBest > 0 && !topScores.includes(legacyBest)) topScores.push(legacyBest);
    save.topScores = topScores.sort((a, b) => b - a).slice(0, 10);
    save.best = Math.max(legacyBest, save.topScores[0] ?? 0);
    save.runs = Number.isFinite(parsed.runs) ? Math.max(0, Math.floor(parsed.runs!)) : 0;
    save.totalRows = Number.isFinite(parsed.totalRows) ? Math.max(0, Math.floor(parsed.totalRows!)) : 0;
    save.totalCoins = Number.isFinite(parsed.totalCoins) ? Math.max(0, Math.floor(parsed.totalCoins!)) : 0;
    return save;
  } catch {
    return defaultSave();
  }
}

export function readSave(): SaveData {
  try {
    return parseSave(localStorage.getItem(SAVE_KEY));
  } catch {
    return defaultSave();
  }
}

export function persistSave(save: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {}
}

/** Add a completed run to stats and return whether it set a new record. */
export function recordRun(save: SaveData, score: number, coins: number): boolean {
  const isRecord = score > save.best;
  save.runs += 1;
  save.totalRows += score;
  save.totalCoins += coins;
  if (score > 0) {
    save.topScores = [...save.topScores, score].sort((a, b) => b - a).slice(0, 10);
  }
  save.best = Math.max(save.best, score);
  return isRecord;
}

export function allCharactersUnlocked(save: SaveData): boolean {
  return save.unlocked.length >= CHARACTERS.length;
}
