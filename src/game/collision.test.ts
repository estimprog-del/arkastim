import { describe, expect, it } from 'vitest';
import {
  circleRectHit,
  enforceMinVertical,
  normalizeSpeed,
  reflectVelocity,
  type Rect,
} from './collision';

const brick: Rect = { x: 100, y: 100, w: 80, h: 26 };

describe('circleRectHit', () => {
  it('no colisiona cuando está lejos', () => {
    expect(circleRectHit(20, 20, 8, brick)).toBeNull();
  });

  it('detecta impacto superior con normal vertical', () => {
    const hit = circleRectHit(140, 96, 8, brick);
    expect(hit).not.toBeNull();
    expect(hit?.ny).toBeLessThan(-0.9);
    expect(Math.abs(hit?.nx ?? 1)).toBeLessThan(0.01);
    expect(hit?.penetration).toBeGreaterThan(0);
  });

  it('detecta esquina con normal diagonal', () => {
    const hit = circleRectHit(97, 97, 8, brick);
    expect(hit).not.toBeNull();
    expect(hit?.nx).toBeLessThan(0);
    expect(hit?.ny).toBeLessThan(0);
    expect(Math.hypot(hit?.nx ?? 0, hit?.ny ?? 0)).toBeCloseTo(1, 5);
  });

  it('si el centro está dentro elige la salida más cercana', () => {
    const hit = circleRectHit(104, 113, 8, brick);
    expect(hit).not.toBeNull();
    expect(hit?.nx).toBe(-1);
    expect(hit?.ny).toBe(0);
    expect(hit?.penetration).toBeCloseTo(12, 5);
  });

  it('no atraviesa un ladrillo a la velocidad máxima con subpasos de 240 Hz', () => {
    let x = brick.x - 30;
    const y = brick.y + brick.h / 2;
    const r = 8;
    const speed = 940;
    const dt = 1 / 240;
    let hit = null;
    for (let i = 0; i < 90 && !hit; i++) {
      x += speed * dt;
      hit = circleRectHit(x, y, r, brick);
    }
    expect(hit).not.toBeNull();
  });
});

describe('respuesta física', () => {
  it('refleja la velocidad sobre la normal', () => {
    const [vx, vy] = reflectVelocity(100, -50, 0, 1);
    expect(vx).toBe(100);
    expect(vy).toBe(50);
  });

  it('normaliza el módulo exacto', () => {
    const [vx, vy] = normalizeSpeed(3, 4, 100);
    expect(Math.hypot(vx, vy)).toBeCloseTo(100, 6);
  });

  it('evita el bucle horizontal conservando velocidad y sentido', () => {
    const [vx, vy] = enforceMinVertical(500, 2, 0.18);
    expect(Math.abs(vy)).toBeGreaterThanOrEqual(500 * 0.18 - 1e-6);
    expect(vy).toBeGreaterThan(0);
    expect(vx).toBeGreaterThan(0);
    expect(Math.hypot(vx, vy)).toBeCloseTo(Math.hypot(500, 2), 4);
  });

  it('no toca velocidades que ya tienen componente vertical suficiente', () => {
    expect(enforceMinVertical(100, -80, 0.18)).toEqual([100, -80]);
  });
});
