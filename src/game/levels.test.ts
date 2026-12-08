import { describe, expect, it } from 'vitest';
import { LEVELS } from './levels';

const VALID = new Set(['.', '1', '2', '3', '4', '5', 'R', 'S', 'X', 'E']);

describe('definición de niveles', () => {
  it('tiene exactamente 10 niveles con ids únicos y progresivos', () => {
    expect(LEVELS).toHaveLength(10);
    expect(LEVELS.map((level) => level.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('todas las filas tienen 12 columnas y símbolos válidos', () => {
    for (const level of LEVELS) {
      expect(level.rows.length).toBeGreaterThan(0);
      for (const row of level.rows) {
        expect(row, `nivel ${level.id}`).toHaveLength(12);
        for (const char of row) expect(VALID.has(char), `símbolo ${char} en nivel ${level.id}`).toBe(true);
      }
    }
  });

  it('cada nivel tiene al menos un ladrillo destructible', () => {
    for (const level of LEVELS) {
      const destructible = level.rows.join('').replace(/[.X]/g, '').length;
      expect(destructible, `nivel ${level.id}`).toBeGreaterThan(0);
    }
  });

  it('cada nivel define nombre, tema y dificultad válida', () => {
    for (const level of LEVELS) {
      expect(level.name.length).toBeGreaterThan(2);
      expect(level.theme.length).toBeGreaterThan(2);
      expect(level.difficulty).toBeGreaterThanOrEqual(1);
      expect(level.difficulty).toBeLessThanOrEqual(5);
    }
  });
});
