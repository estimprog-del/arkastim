import { clamp } from './math';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CircleRectHit {
  /** Normal unitaria que apunta desde el rectángulo hacia el círculo. */
  nx: number;
  ny: number;
  /** Distancia mínima para sacar el círculo del rectángulo. */
  penetration: number;
  closestX: number;
  closestY: number;
}

/**
 * Colisión círculo ↔ rectángulo con normal correcta también en esquinas y
 * cuando el centro del círculo queda dentro del rectángulo.
 */
export function circleRectHit(cx: number, cy: number, r: number, rect: Rect): CircleRectHit | null {
  const closestX = clamp(cx, rect.x, rect.x + rect.w);
  const closestY = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - closestX;
  const dy = cy - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq > r * r) return null;

  if (distSq > 1e-9) {
    const dist = Math.sqrt(distSq);
    return {
      nx: dx / dist,
      ny: dy / dist,
      penetration: r - dist,
      closestX,
      closestY,
    };
  }

  // El centro está dentro del rectángulo: elegimos la salida más cercana.
  const toLeft = cx - rect.x;
  const toRight = rect.x + rect.w - cx;
  const toTop = cy - rect.y;
  const toBottom = rect.y + rect.h - cy;
  const min = Math.min(toLeft, toRight, toTop, toBottom);

  if (min === toLeft) {
    return { nx: -1, ny: 0, penetration: toLeft + r, closestX: rect.x, closestY: cy };
  }
  if (min === toRight) {
    return { nx: 1, ny: 0, penetration: toRight + r, closestX: rect.x + rect.w, closestY: cy };
  }
  if (min === toTop) {
    return { nx: 0, ny: -1, penetration: toTop + r, closestX: cx, closestY: rect.y };
  }
  return { nx: 0, ny: 1, penetration: toBottom + r, closestX: cx, closestY: rect.y + rect.h };
}

/** Refleja un vector de velocidad sobre una normal unitaria. */
export function reflectVelocity(vx: number, vy: number, nx: number, ny: number): [number, number] {
  const dot = vx * nx + vy * ny;
  return [vx - 2 * dot * nx, vy - 2 * dot * ny];
}

/** Reajusta la velocidad a un módulo exacto (evita que la bola gane o pierda energía). */
export function normalizeSpeed(vx: number, vy: number, speed: number): [number, number] {
  const length = Math.hypot(vx, vy);
  if (length < 1e-8) return [0, -speed];
  return [(vx / length) * speed, (vy / length) * speed];
}

/**
 * Evita el clásico bucle horizontal: garantiza una componente vertical mínima
 * conservando el módulo y el cuadrante de la velocidad.
 */
export function enforceMinVertical(
  vx: number,
  vy: number,
  minVerticalRatio: number,
): [number, number] {
  const speed = Math.hypot(vx, vy);
  if (speed < 1e-8) return [0, -1];

  const minVy = speed * minVerticalRatio;
  if (Math.abs(vy) >= minVy) return [vx, vy];

  const newVy = (vy === 0 ? -1 : Math.sign(vy)) * minVy;
  const newVxMag = Math.sqrt(Math.max(0, speed * speed - newVy * newVy));
  const newVx = (vx === 0 ? 1 : Math.sign(vx)) * newVxMag;
  return [newVx, newVy];
}
