import { STORAGE_KEYS } from './constants';
import { readJson, readStorage, writeJson, writeStorage } from '../platform/storage';

export interface Progress {
  highScore: number;
  unlocked: number;
  levelScores: Record<string, number>;
  lastLevel: number;
}

const DEFAULT_PROGRESS: Progress = {
  highScore: 0,
  unlocked: 1,
  levelScores: {},
  lastLevel: 1,
};

export function loadProgress(): Progress {
  const highScore = Number(readStorage(STORAGE_KEYS.highScore) ?? 0);
  const unlocked = Number(readStorage(STORAGE_KEYS.unlocked) ?? 1);
  const levelScores = readJson<Record<string, number>>(STORAGE_KEYS.levelScores, {});
  const lastLevel = Number(readStorage(STORAGE_KEYS.lastLevel) ?? 1);
  return {
    highScore: Number.isFinite(highScore) ? Math.max(0, highScore) : 0,
    unlocked: Number.isFinite(unlocked) ? Math.min(10, Math.max(1, unlocked)) : 1,
    levelScores,
    lastLevel: Number.isFinite(lastLevel) ? Math.min(10, Math.max(1, lastLevel)) : 1,
  };
}

export function saveHighScore(score: number): number {
  const high = Math.max(score, Number(readStorage(STORAGE_KEYS.highScore) ?? 0) || 0);
  writeStorage(STORAGE_KEYS.highScore, String(high));
  return high;
}

export function unlockLevel(levelNumber: number): number {
  const current = Math.max(1, Number(readStorage(STORAGE_KEYS.unlocked) ?? 1) || 1);
  const next = Math.min(10, Math.max(current, levelNumber + 1));
  writeStorage(STORAGE_KEYS.unlocked, String(next));
  return next;
}

export function saveLevelScore(levelNumber: number, score: number): void {
  const scores = readJson<Record<string, number>>(STORAGE_KEYS.levelScores, {});
  const key = String(levelNumber);
  if ((scores[key] ?? 0) < score) {
    scores[key] = score;
    writeJson(STORAGE_KEYS.levelScores, scores);
  }
}

export function saveLastLevel(levelNumber: number): void {
  writeStorage(STORAGE_KEYS.lastLevel, String(levelNumber));
}

export function getHighScore(): number {
  return Number(readStorage(STORAGE_KEYS.highScore) ?? 0) || 0;
}

export function getUnlocked(): number {
  return Math.min(10, Math.max(1, Number(readStorage(STORAGE_KEYS.unlocked) ?? 1) || 1));
}

export { DEFAULT_PROGRESS };
