import { describe, expect, it } from 'vitest';
import { defaultSave, parseSave, recordRun, WELCOME_COINS } from '../src/save';

describe('save data', () => {
  it('starts new players with the welcome coins', () => {
    expect(defaultSave().coins).toBe(WELCOME_COINS);
    expect(parseSave(null).coins).toBe(WELCOME_COINS);
  });

  it('migrates legacy best scores into the top list', () => {
    const save = parseSave(JSON.stringify({ coins: 5, best: 42, character: 'chicken', unlocked: ['chicken'] }));
    expect(save.best).toBe(42);
    expect(save.topScores[0]).toBe(42);
  });

  it('keeps the top ten scores and records run totals', () => {
    const save = defaultSave();
    for (let score = 1; score <= 12; score++) recordRun(save, score, score);
    expect(save.runs).toBe(12);
    expect(save.totalRows).toBe(78);
    expect(save.topScores).toHaveLength(10);
    expect(save.topScores[0]).toBe(12);
    expect(save.best).toBe(12);
  });

  it('sanitizes unknown characters and invalid values', () => {
    const save = parseSave(JSON.stringify({
      coins: -10,
      best: -2,
      character: 'unknown',
      unlocked: ['chicken', 'unknown'],
      topScores: [3, 3, 'x', -2, 8],
    }));
    expect(save.coins).toBe(0);
    expect(save.character).toBe('chicken');
    expect(save.unlocked).toEqual(['chicken']);
    expect(save.topScores).toEqual([8, 3, 3]);
  });
});
