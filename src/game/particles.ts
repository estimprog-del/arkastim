import { clamp, rand } from './math';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
  drag: number;
  kind: 'spark' | 'square' | 'ring';
}

const MAX_PARTICLES = 420;

function parseColor(color: string): { r: number; g: number; b: number } {
  if (color.startsWith('#')) {
    const hex = color.slice(1);
    const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
    const n = Number.parseInt(full.slice(0, 6), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  return { r: 57, g: 213, b: 255 };
}

export class ParticleSystem {
  private particles: Particle[] = [];
  private colors = new Map<string, { r: number; g: number; b: number }>();

  private colorOf(color: string): { r: number; g: number; b: number } {
    let parsed = this.colors.get(color);
    if (!parsed) {
      parsed = parseColor(color);
      this.colors.set(color, parsed);
    }
    return parsed;
  }

  spawnBurst(
    x: number,
    y: number,
    color: string,
    count = 14,
    options: { speed?: number; size?: number; gravity?: number; life?: number } = {},
  ): void {
    const speed = options.speed ?? 180;
    const size = options.size ?? 3;
    const gravity = options.gravity ?? 240;
    const life = options.life ?? 0.6;

    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const angle = rand(0, Math.PI * 2);
      const velocity = rand(speed * 0.25, speed);
      const maxLife = rand(life * 0.55, life);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - rand(0, speed * 0.3),
        life: maxLife,
        maxLife,
        size: rand(size * 0.5, size),
        color,
        gravity,
        drag: 0.985,
        kind: Math.random() > 0.7 ? 'square' : 'spark',
      });
    }
  }

  spawnRing(x: number, y: number, color: string, size = 18): void {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.35,
      maxLife: 0.35,
      size,
      color,
      gravity: 0,
      drag: 1,
      kind: 'ring',
    });
  }

  spawnTrail(x: number, y: number, color: string): void {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    const maxLife = rand(0.18, 0.34);
    this.particles.push({
      x,
      y,
      vx: rand(-18, 18),
      vy: rand(-18, 18),
      life: maxLife,
      maxLife,
      size: rand(1.4, 3.2),
      color,
      gravity: 0,
      drag: 0.96,
      kind: 'spark',
    });
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (!p) continue;
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.vx *= p.drag;
      p.vy *= p.drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const p of this.particles) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      const { r, g, b } = this.colorOf(p.color);
      if (p.kind === 'ring') {
        ctx.strokeStyle = `rgba(${r},${g},${b},${alpha * 0.65})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - alpha) + 4, 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }
      ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
      if (p.kind === 'square') {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  clear(): void {
    this.particles.length = 0;
  }
}
