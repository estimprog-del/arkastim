import { clamp, hexToRgb, rand, withAlpha } from './math';

type ThemeId =
  | 'retro-grid'
  | 'synthwave'
  | 'circuit'
  | 'space'
  | 'plasma'
  | 'aurora'
  | 'hex'
  | 'matrix'
  | 'blueprint'
  | 'lava';

const THEME_IDS: readonly ThemeId[] = [
  'retro-grid',
  'synthwave',
  'circuit',
  'space',
  'plasma',
  'aurora',
  'hex',
  'matrix',
  'blueprint',
  'lava',
];

export function isThemeId(value: string): value is ThemeId {
  return (THEME_IDS as readonly string[]).includes(value);
}

interface Star {
  x: number;
  y: number;
  r: number;
  a: number;
  twinkle: number;
}

interface MatrixColumn {
  x: number;
  y: number;
  speed: number;
  length: number;
  glyphs: string[];
}

interface Ember {
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
  life: number;
}

interface Point {
  x: number;
  y: number;
}

interface CircuitTrace {
  points: Point[];
  length: number;
}

interface Pulse {
  trace: number;
  t: number;
  speed: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function traceLength(points: Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (a && b) total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}

function pointOnTrace(points: Point[], distance: number): Point {
  let remaining = distance;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    const segment = Math.hypot(b.x - a.x, b.y - a.y);
    if (remaining <= segment && segment > 0) {
      const t = remaining / segment;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    remaining -= segment;
  }
  return points[points.length - 1] ?? { x: 0, y: 0 };
}

const MATRIX_GLYPHS = '01ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ<>/\\[]{}=+*';

export class BackgroundRenderer {
  private width = 960;
  private height = 640;
  private theme: ThemeId = 'retro-grid';
  private time = 0;
  private base: HTMLCanvasElement;
  private baseCtx: CanvasRenderingContext2D;
  private plasmaCanvas: HTMLCanvasElement;
  private plasmaCtx: CanvasRenderingContext2D;
  private plasmaImage: ImageData | null = null;
  private stars: Star[] = [];
  private twinkles: Star[] = [];
  private traces: CircuitTrace[] = [];
  private pulses: Pulse[] = [];
  private matrixColumns: MatrixColumn[] = [];
  private embers: Ember[] = [];
  private hexCenters: Point[] = [];
  private auroraPhase: number[] = [];
  private vignette: CanvasGradient | null = null;
  private scanCanvas: HTMLCanvasElement | null = null;
  private scanPattern: CanvasPattern | null = null;
  private needsRebuild = true;
  private shootingStar = { x: 0, y: 0, life: 0, cooldown: 4 };

  constructor() {
    this.base = document.createElement('canvas');
    const ctx = this.base.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D no disponible');
    this.baseCtx = ctx;

    this.plasmaCanvas = document.createElement('canvas');
    this.plasmaCanvas.width = 120;
    this.plasmaCanvas.height = 80;
    const plasmaCtx = this.plasmaCanvas.getContext('2d', { willReadFrequently: true });
    if (!plasmaCtx) throw new Error('Canvas 2D no disponible');
    this.plasmaCtx = plasmaCtx;

    const scan = document.createElement('canvas');
    scan.width = 2;
    scan.height = 4;
    const scanCtx = scan.getContext('2d');
    if (scanCtx) {
      scanCtx.fillStyle = 'rgba(0,0,0,0.22)';
      scanCtx.fillRect(0, 0, 2, 1);
      this.scanCanvas = scan;
    }
  }

  setTheme(theme: string): void {
    const next = isThemeId(theme) ? theme : 'retro-grid';
    if (next === this.theme) return;
    this.theme = next;
    this.time = 0;
    this.needsRebuild = true;
  }

  resize(width: number, height: number): void {
    const w = Math.max(320, Math.round(width));
    const h = Math.max(320, Math.round(height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.base.width = w;
    this.base.height = h;
    this.needsRebuild = true;
  }

  update(dt: number): void {
    this.time += dt;
    if (this.needsRebuild) this.rebuild();
    this.updateMatrix(dt);
    this.updateEmbers(dt);
    this.updatePulses(dt);
    this.shootingStar.cooldown -= dt;
    if (this.shootingStar.life > 0) {
      this.shootingStar.life -= dt;
      this.shootingStar.x += 520 * dt;
      this.shootingStar.y += 190 * dt;
    } else if (this.shootingStar.cooldown <= 0 && this.theme === 'space') {
      this.shootingStar = {
        x: this.width * rand(0.1, 0.5),
        y: this.height * rand(0.08, 0.35),
        life: 1.1,
        cooldown: rand(6, 13),
      };
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.needsRebuild) this.rebuild();
    ctx.drawImage(this.base, 0, 0);

    switch (this.theme) {
      case 'retro-grid':
        this.drawRetroGrid(ctx);
        break;
      case 'synthwave':
        this.drawSynthwave(ctx);
        break;
      case 'circuit':
        this.drawCircuit(ctx);
        break;
      case 'space':
        this.drawSpace(ctx);
        break;
      case 'plasma':
        this.drawPlasma(ctx);
        break;
      case 'aurora':
        this.drawAurora(ctx);
        break;
      case 'hex':
        this.drawHex(ctx);
        break;
      case 'matrix':
        this.drawMatrix(ctx);
        break;
      case 'blueprint':
        this.drawBlueprint(ctx);
        break;
      case 'lava':
        this.drawLava(ctx);
        break;
    }

    this.drawOverlayFx(ctx);
  }

  private rebuild(): void {
    this.needsRebuild = false;
    const { width: w, height: h, baseCtx: ctx, theme } = this;
    const rng = mulberry32(hashString(theme) ^ (w * 73856093) ^ (h * 19349663));

    ctx.clearRect(0, 0, w, h);
    this.stars = [];
    this.twinkles = [];
    this.traces = [];
    this.pulses = [];
    this.matrixColumns = [];
    this.embers = [];
    this.hexCenters = [];
    this.auroraPhase = [];

    const starCount = theme === 'space' || theme === 'synthwave' ? 150 : 80;
    for (let i = 0; i < starCount; i++) {
      const star: Star = {
        x: rng() * w,
        y: rng() * h * (theme === 'synthwave' ? 0.5 : 0.8),
        r: rng() < 0.88 ? rng() * 1.1 + 0.3 : rng() * 2 + 1,
        a: rng() * 0.5 + 0.12,
        twinkle: rng() * Math.PI * 2,
      };
      this.stars.push(star);
      if (i % 3 === 0) this.twinkles.push(star);
    }

    this.vignette = ctx.createRadialGradient(
      w / 2,
      h / 2,
      Math.min(w, h) * 0.24,
      w / 2,
      h / 2,
      Math.max(w, h) * 0.78,
    );
    this.vignette.addColorStop(0, 'rgba(0,0,0,0)');
    this.vignette.addColorStop(0.68, 'rgba(0,0,0,0.16)');
    this.vignette.addColorStop(1, 'rgba(0,0,0,0.62)');

    switch (theme) {
      case 'retro-grid':
        this.buildRetroGrid(ctx, rng);
        break;
      case 'synthwave':
        this.buildSynthwave(ctx, rng);
        break;
      case 'circuit':
        this.buildCircuit(ctx, rng);
        break;
      case 'space':
        this.buildSpace(ctx, rng);
        break;
      case 'plasma':
        this.buildPlasma(ctx);
        break;
      case 'aurora':
        this.buildAurora(ctx, rng);
        break;
      case 'hex':
        this.buildHex(ctx, rng);
        break;
      case 'matrix':
        this.buildMatrix(ctx, rng);
        break;
      case 'blueprint':
        this.buildBlueprint(ctx, rng);
        break;
      case 'lava':
        this.buildLava(ctx, rng);
        break;
    }
  }

  // ---------------------------------------------------------------- retro grid
  private buildRetroGrid(ctx: CanvasRenderingContext2D, rng: () => number): void {
    const { width: w, height: h } = this;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#03040c');
    sky.addColorStop(0.4, '#0a0724');
    sky.addColorStop(0.72, '#1b0b3a');
    sky.addColorStop(1, '#050914');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    for (const star of this.stars) {
      ctx.fillStyle = `rgba(180, 220, 255, ${star.a * 0.7})`;
      ctx.fillRect(star.x, star.y, star.r, star.r);
    }

    const horizon = h * 0.44;
    const glow = ctx.createRadialGradient(w / 2, horizon, 10, w / 2, horizon, w * 0.55);
    glow.addColorStop(0, 'rgba(255, 95, 210, 0.28)');
    glow.addColorStop(0.4, 'rgba(124, 108, 255, 0.12)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const sunR = Math.min(w, h) * 0.135;
    const sunY = horizon - sunR * 0.35;
    const sun = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
    sun.addColorStop(0, '#ffe66d');
    sun.addColorStop(0.45, '#ff9f43');
    sun.addColorStop(1, '#ff4d8d');
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, sunY, sunR, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = sun;
    ctx.fillRect(w / 2 - sunR, sunY - sunR, sunR * 2, sunR * 2);
    ctx.fillStyle = '#0a0724';
    for (let i = 0; i < 7; i++) {
      const y = sunY + sunR * (0.05 + i * 0.13);
      ctx.fillRect(w / 2 - sunR, y, sunR * 2, 2 + i * 0.9);
    }
    ctx.restore();

    const horizonLine = ctx.createLinearGradient(0, 0, w, 0);
    horizonLine.addColorStop(0, 'rgba(57, 213, 255, 0)');
    horizonLine.addColorStop(0.5, 'rgba(57, 213, 255, 0.75)');
    horizonLine.addColorStop(1, 'rgba(57, 213, 255, 0)');
    ctx.fillStyle = horizonLine;
    ctx.fillRect(0, horizon, w, 1.5);

    for (let i = 0; i < 16; i++) {
      const x = rng() * w;
      const y = rng() * horizon * 0.85;
      ctx.fillStyle = `rgba(255,255,255,${rng() * 0.25})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  private drawRetroGrid(ctx: CanvasRenderingContext2D): void {
    const { width: w, height: h, time } = this;
    const horizon = h * 0.44;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizon, w, h - horizon);
    ctx.clip();

    for (let i = 0; i < 20; i++) {
      const phase = ((i / 20 + time * 0.055) % 1 + 1) % 1;
      const y = horizon + (h - horizon) * phase * phase;
      ctx.strokeStyle = `rgba(57, 213, 255, ${0.05 + phase * 0.34})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const vanishX = w / 2;
    for (let i = -10; i <= 10; i++) {
      ctx.strokeStyle = i === 0 ? 'rgba(255, 95, 210, 0.3)' : 'rgba(57, 213, 255, 0.12)';
      ctx.beginPath();
      ctx.moveTo(vanishX + i * 18, horizon);
      ctx.lineTo(vanishX + i * (w * 0.19), h);
      ctx.stroke();
    }

    const floorGlow = ctx.createLinearGradient(0, horizon, 0, h);
    floorGlow.addColorStop(0, 'rgba(255, 95, 210, 0.1)');
    floorGlow.addColorStop(0.5, 'rgba(57, 213, 255, 0.04)');
    floorGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = floorGlow;
    ctx.fillRect(0, horizon, w, h - horizon);
    ctx.restore();
  }

  // ----------------------------------------------------------------- synthwave
  private buildSynthwave(ctx: CanvasRenderingContext2D, rng: () => number): void {
    const { width: w, height: h } = this;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0b0326');
    sky.addColorStop(0.35, '#2a0a4a');
    sky.addColorStop(0.58, '#7a1a5e');
    sky.addColorStop(0.72, '#e0446b');
    sky.addColorStop(0.76, '#ff9a5c');
    sky.addColorStop(0.8, '#1a0b2e');
    sky.addColorStop(1, '#070310');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    for (const star of this.stars) {
      ctx.fillStyle = `rgba(255, 230, 255, ${star.a * 0.55})`;
      ctx.fillRect(star.x, star.y, star.r, star.r);
    }

    const horizon = h * 0.72;
    const sunR = Math.min(w, h) * 0.16;
    const sunY = horizon - sunR * 0.28;
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, sunY, sunR, 0, Math.PI * 2);
    ctx.clip();
    const sun = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
    sun.addColorStop(0, '#ffe66d');
    sun.addColorStop(0.5, '#ff8a5c');
    sun.addColorStop(1, '#ff3d81');
    ctx.fillStyle = sun;
    ctx.fillRect(w / 2 - sunR, sunY - sunR, sunR * 2, sunR * 2);
    ctx.fillStyle = '#3a0c4a';
    for (let i = 0; i < 8; i++) {
      const y = sunY + sunR * (0.12 + i * 0.115);
      ctx.fillRect(w / 2 - sunR, y, sunR * 2, 2 + i * 1.05);
    }
    ctx.restore();

    ctx.fillStyle = '#120526';
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    let x = 0;
    while (x < w) {
      const step = 60 + rng() * 90;
      const peak = horizon - 35 - rng() * 80;
      ctx.lineTo(x + step / 2, peak);
      ctx.lineTo(x + step, horizon);
      x += step;
    }
    ctx.lineTo(w, horizon);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 61, 129, 0.16)';
    ctx.fillRect(0, horizon - 1, w, 2);
  }

  private drawSynthwave(ctx: CanvasRenderingContext2D): void {
    const { width: w, height: h, time } = this;
    const horizon = h * 0.72;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizon, w, h - horizon);
    ctx.clip();

    for (let i = 0; i < 18; i++) {
      const phase = ((i / 18 + time * 0.06) % 1 + 1) % 1;
      const y = horizon + (h - horizon) * phase * phase;
      ctx.strokeStyle = `rgba(255, 61, 129, ${0.06 + phase * 0.36})`;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let i = -9; i <= 9; i++) {
      ctx.strokeStyle = i === 0 ? 'rgba(255, 230, 109, 0.28)' : 'rgba(255, 61, 129, 0.16)';
      ctx.beginPath();
      ctx.moveTo(w / 2 + i * 14, horizon);
      ctx.lineTo(w / 2 + i * (w * 0.17), h);
      ctx.stroke();
    }

    const glow = ctx.createLinearGradient(0, horizon, 0, h);
    glow.addColorStop(0, 'rgba(255, 61, 129, 0.2)');
    glow.addColorStop(0.6, 'rgba(124, 108, 255, 0.04)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, horizon, w, h - horizon);
    ctx.restore();
  }

  // ------------------------------------------------------------------- circuit
  private buildCircuit(ctx: CanvasRenderingContext2D, rng: () => number): void {
    const { width: w, height: h } = this;
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#020a10');
    bg.addColorStop(0.5, '#04131c');
    bg.addColorStop(1, '#02070d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(57, 213, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    for (let t = 0; t < 16; t++) {
      const points: Point[] = [];
      let x = Math.floor(rng() * (w / 32)) * 32;
      let y = Math.floor(rng() * (h / 32)) * 32;
      points.push({ x, y });
      const segments = 4 + Math.floor(rng() * 5);
      const horizontalFirst = rng() > 0.5;
      for (let s = 0; s < segments; s++) {
        const distance = (2 + Math.floor(rng() * 5)) * 32;
        const horizontal = s % 2 === 0 ? horizontalFirst : !horizontalFirst;
        if (horizontal) x = clamp(x + (rng() > 0.5 ? distance : -distance), 16, w - 16);
        else y = clamp(y + (rng() > 0.5 ? distance : -distance), 16, h - 16);
        points.push({ x, y });
      }
      this.traces.push({ points, length: traceLength(points) });

      ctx.strokeStyle = 'rgba(57, 213, 255, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      for (const p of points) {
        ctx.fillStyle = 'rgba(57, 213, 255, 0.22)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (let i = 0; i < 6; i++) {
      this.pulses.push({
        trace: Math.floor(rng() * Math.max(1, this.traces.length)),
        t: rng(),
        speed: 0.08 + rng() * 0.16,
      });
    }

    for (let i = 0; i < 18; i++) {
      const x = Math.floor(rng() * (w / 32)) * 32;
      const y = Math.floor(rng() * (h / 32)) * 32;
      ctx.fillStyle = 'rgba(77, 255, 168, 0.22)';
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
  }

  private updatePulses(dt: number): void {
    if (this.theme !== 'circuit') return;
    for (const pulse of this.pulses) {
      pulse.t += pulse.speed * dt;
      if (pulse.t > 1) {
        pulse.t = 0;
        pulse.trace = Math.floor(Math.random() * Math.max(1, this.traces.length));
      }
    }
  }

  private drawCircuit(ctx: CanvasRenderingContext2D): void {
    const { time } = this;
    for (const pulse of this.pulses) {
      const trace = this.traces[pulse.trace];
      if (!trace) continue;
      const p = pointOnTrace(trace.points, trace.length * pulse.t);
      const flicker = 0.65 + Math.sin(time * 9 + pulse.speed * 40) * 0.35;
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 14);
      glow.addColorStop(0, `rgba(77, 255, 168, ${0.55 * flicker})`);
      glow.addColorStop(0.35, `rgba(57, 213, 255, ${0.25 * flicker})`);
      glow.addColorStop(1, 'rgba(57, 213, 255, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(p.x - 14, p.y - 14, 28, 28);
      ctx.fillStyle = `rgba(220, 255, 250, ${0.9 * flicker})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --------------------------------------------------------------------- space
  private buildSpace(ctx: CanvasRenderingContext2D, rng: () => number): void {
    const { width: w, height: h } = this;
    const bg = ctx.createRadialGradient(w * 0.35, h * 0.4, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
    bg.addColorStop(0, '#0b1233');
    bg.addColorStop(0.45, '#060a1d');
    bg.addColorStop(1, '#02030a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const nebulaColors = ['rgba(124, 108, 255, 0.16)', 'rgba(255, 95, 210, 0.1)', 'rgba(57, 213, 255, 0.1)'];
    for (let i = 0; i < 5; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = Math.min(w, h) * (0.18 + rng() * 0.3);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, nebulaColors[i % nebulaColors.length] ?? 'rgba(124,108,255,0.1)');
      g.addColorStop(0.6, 'rgba(20, 25, 70, 0.06)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    for (const star of this.stars) {
      ctx.fillStyle = `rgba(220, 240, 255, ${star.a})`;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const px = w * 0.82;
    const py = h * 0.2;
    const pr = Math.min(w, h) * 0.085;
    const planet = ctx.createRadialGradient(px - pr * 0.4, py - pr * 0.4, pr * 0.1, px, py, pr);
    planet.addColorStop(0, '#5b7cff');
    planet.addColorStop(0.55, '#2a2a7a');
    planet.addColorStop(1, '#070617');
    ctx.fillStyle = planet;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.35);
    ctx.strokeStyle = 'rgba(255, 176, 58, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, pr * 1.65, pr * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawSpace(ctx: CanvasRenderingContext2D): void {
    const { time } = this;
    for (const star of this.twinkles) {
      const a = star.a * (0.55 + 0.45 * Math.sin(time * 2 + star.twinkle));
      ctx.fillStyle = `rgba(220, 240, 255, ${Math.max(0, a)})`;
      ctx.fillRect(star.x, star.y, star.r + 0.5, star.r + 0.5);
    }

    if (this.shootingStar.life > 0) {
      const s = this.shootingStar;
      const grad = ctx.createLinearGradient(s.x, s.y, s.x - 90, s.y - 33);
      grad.addColorStop(0, `rgba(255,255,255,${clamp(s.life, 0, 1)})`);
      grad.addColorStop(1, 'rgba(57, 213, 255, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - 90, s.y - 33);
      ctx.stroke();
    }
  }

  // -------------------------------------------------------------------- plasma
  private buildPlasma(ctx: CanvasRenderingContext2D): void {
    const { width: w, height: h } = this;
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0c0320');
    bg.addColorStop(0.5, '#12042e');
    bg.addColorStop(1, '#020617');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }

  private drawPlasma(ctx: CanvasRenderingContext2D): void {
    const pw = this.plasmaCanvas.width;
    const ph = this.plasmaCanvas.height;
    if (!this.plasmaImage) this.plasmaImage = this.plasmaCtx.createImageData(pw, ph);
    const data = this.plasmaImage.data;
    const t = this.time;
    const cx = pw * 0.5;
    const cy = ph * 0.5;

    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const v =
          Math.sin(x * 0.09 + t * 0.9) +
          Math.sin(y * 0.11 - t * 0.7) +
          Math.sin((x + y) * 0.055 + t * 1.25) +
          Math.sin(Math.hypot(dx, dy) * 0.12 - t * 1.4);
        const n = (v + 4) / 8;
        const i = (y * pw + x) * 4;
        data[i] = Math.round(18 + n * 92);
        data[i + 1] = Math.round(8 + n * 42);
        data[i + 2] = Math.round(40 + n * 130);
        data[i + 3] = 235;
      }
    }
    this.plasmaCtx.putImageData(this.plasmaImage, 0, 0);
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.plasmaCanvas, 0, 0, this.width, this.height);
    ctx.restore();
  }

  // -------------------------------------------------------------------- aurora
  private buildAurora(ctx: CanvasRenderingContext2D, rng: () => number): void {
    const { width: w, height: h } = this;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#01040f');
    sky.addColorStop(0.45, '#041224');
    sky.addColorStop(0.8, '#062b2c');
    sky.addColorStop(1, '#02070b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    for (const star of this.stars) {
      ctx.fillStyle = `rgba(210, 245, 255, ${star.a * 0.8})`;
      ctx.fillRect(star.x, star.y, star.r, star.r);
    }

    this.auroraPhase = Array.from({ length: 4 }, () => rng() * Math.PI * 2);

    ctx.fillStyle = '#010409';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.9);
    for (let x = 0; x <= w; x += 40) {
      ctx.lineTo(x, h * 0.9 - Math.sin(x * 0.01 + rng() * 0.4) * 16);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }

  private drawAurora(ctx: CanvasRenderingContext2D): void {
    const { width: w, height: h, time } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let band = 0; band < 3; band++) {
      const phase = this.auroraPhase[band] ?? 0;
      const top = h * (0.16 + band * 0.09);
      const height = h * 0.4;
      const gradient = ctx.createLinearGradient(0, top, 0, top + height);
      const hue = band === 0 ? '77, 255, 168' : band === 1 ? '57, 213, 255' : '180, 108, 255';
      gradient.addColorStop(0, `rgba(${hue}, 0)`);
      gradient.addColorStop(0.4, `rgba(${hue}, 0.13)`);
      gradient.addColorStop(0.7, `rgba(${hue}, 0.05)`);
      gradient.addColorStop(1, `rgba(${hue}, 0)`);

      ctx.beginPath();
      ctx.moveTo(0, top + height);
      for (let x = 0; x <= w; x += 24) {
        const y =
          top +
          Math.sin(x * 0.006 + time * 0.35 + phase) * 32 +
          Math.sin(x * 0.017 - time * 0.22 + phase * 2) * 18;
        ctx.lineTo(x, y);
      }
      for (let x = w; x >= 0; x -= 24) {
        const y =
          top +
          height +
          Math.sin(x * 0.005 - time * 0.25 + phase) * 40 +
          Math.sin(x * 0.013 + time * 0.3) * 12;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = gradient;
      ctx.fill();
    }
    ctx.restore();
  }

  // ----------------------------------------------------------------------- hex
  private buildHex(ctx: CanvasRenderingContext2D, rng: () => number): void {
    const { width: w, height: h } = this;
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#020912');
    bg.addColorStop(0.5, '#04141c');
    bg.addColorStop(1, '#080418');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const size = 34;
    const hexH = Math.sqrt(3) * size;
    for (let row = -1; row * hexH < h + hexH; row++) {
      for (let col = -1; col * size * 1.5 < w + size * 2; col++) {
        const cx = col * size * 1.5;
        const cy = row * hexH + (col % 2 === 0 ? 0 : hexH / 2);
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = (Math.PI / 3) * i;
          const x = cx + size * Math.cos(angle);
          const y = cy + size * Math.sin(angle);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = 'rgba(57, 213, 255, 0.07)';
        ctx.lineWidth = 1;
        ctx.stroke();
        if (rng() < 0.035) {
          ctx.fillStyle = 'rgba(57, 213, 255, 0.05)';
          ctx.fill();
          this.hexCenters.push({ x: cx, y: cy });
        }
      }
    }

    for (let i = 0; i < 5; i++) {
      this.hexCenters.push({ x: rng() * w, y: rng() * h });
    }
  }

  private drawHex(ctx: CanvasRenderingContext2D): void {
    const { width: w, height: h, time } = this;
    const scanY = ((time * 45) % (h + 200)) - 100;
    const scan = ctx.createLinearGradient(0, scanY - 80, 0, scanY + 80);
    scan.addColorStop(0, 'rgba(57, 213, 255, 0)');
    scan.addColorStop(0.5, 'rgba(57, 213, 255, 0.08)');
    scan.addColorStop(1, 'rgba(57, 213, 255, 0)');
    ctx.fillStyle = scan;
    ctx.fillRect(0, scanY - 80, w, 160);

    for (let i = 0; i < Math.min(this.hexCenters.length, 14); i++) {
      const p = this.hexCenters[i];
      if (!p) continue;
      const pulse = 0.5 + 0.5 * Math.sin(time * 1.6 + i * 1.7);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 46);
      glow.addColorStop(0, `rgba(57, 213, 255, ${0.13 * pulse})`);
      glow.addColorStop(1, 'rgba(57, 213, 255, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(p.x - 46, p.y - 46, 92, 92);
    }
  }

  // -------------------------------------------------------------------- matrix
  private buildMatrix(ctx: CanvasRenderingContext2D, rng: () => number): void {
    const { width: w, height: h } = this;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#010604');
    bg.addColorStop(0.6, '#02110a');
    bg.addColorStop(1, '#010402');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const spacing = 26;
    for (let x = 0; x < w; x += spacing) {
      const length = 10 + Math.floor(rng() * 16);
      const glyphs: string[] = [];
      for (let i = 0; i < length; i++) {
        glyphs.push(MATRIX_GLYPHS[Math.floor(rng() * MATRIX_GLYPHS.length)] ?? '0');
      }
      this.matrixColumns.push({
        x: x + rng() * 6,
        y: rng() * h,
        speed: 50 + rng() * 120,
        length,
        glyphs,
      });
    }
  }

  private updateMatrix(dt: number): void {
    if (this.theme !== 'matrix') return;
    const { height: h } = this;
    for (const column of this.matrixColumns) {
      column.y += column.speed * dt;
      if (column.y - column.length * 18 > h) {
        column.y = -20;
        column.speed = 50 + Math.random() * 120;
        column.length = 10 + Math.floor(Math.random() * 16);
      }
    }
  }

  private drawMatrix(ctx: CanvasRenderingContext2D): void {
    const { matrixColumns, time } = this;
    ctx.save();
    ctx.font = '15px ui-monospace, monospace';
    ctx.textAlign = 'center';
    for (const column of matrixColumns) {
      const glyphCount = Math.min(column.length, 12);
      for (let i = 0; i < glyphCount; i++) {
        const y = column.y - i * 18;
        if (y < -20) continue;
        const glyph = column.glyphs[(i + Math.floor(time * 4)) % column.glyphs.length] ?? '0';
        if (i === 0) {
          ctx.fillStyle = 'rgba(210, 255, 225, 0.9)';
          ctx.shadowColor = 'rgba(77, 255, 168, 0.9)';
          ctx.shadowBlur = 10;
        } else {
          const alpha = (1 - i / glyphCount) * 0.42;
          ctx.fillStyle = `rgba(77, 255, 168, ${alpha})`;
          ctx.shadowBlur = 0;
        }
        ctx.fillText(glyph, column.x, y);
      }
    }
    ctx.restore();
  }

  // ----------------------------------------------------------------- blueprint
  private buildBlueprint(ctx: CanvasRenderingContext2D, rng: () => number): void {
    const { width: w, height: h } = this;
    ctx.fillStyle = '#04101f';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(64, 160, 255, 0.07)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(64, 160, 255, 0.14)';
    for (let x = 0; x < w; x += 120) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 120) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(120, 200, 255, 0.22)';
    for (let i = 0; i < 5; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 30 + rng() * 90;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - r - 14, y);
      ctx.lineTo(x + r + 14, y);
      ctx.moveTo(x, y - r - 14);
      ctx.lineTo(x, y + r + 14);
      ctx.stroke();
    }

    ctx.font = '11px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(120, 200, 255, 0.25)';
    ctx.fillText('ARKA-STM / REV 10', 32, h - 34);
    ctx.fillText('SCALE 1:1 · NEON ENGINE', 32, h - 18);

    ctx.strokeStyle = 'rgba(120, 200, 255, 0.3)';
    const corner = 26;
    const margin = 18;
    const corners: Array<[number, number, number, number]> = [
      [margin, margin, 1, 1],
      [w - margin, margin, -1, 1],
      [margin, h - margin, 1, -1],
      [w - margin, h - margin, -1, -1],
    ];
    for (const [x, y, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(x, y + corner * sy);
      ctx.lineTo(x, y);
      ctx.lineTo(x + corner * sx, y);
      ctx.stroke();
    }
  }

  private drawBlueprint(ctx: CanvasRenderingContext2D): void {
    const { width: w, height: h, time } = this;
    const y = ((time * 36) % (h + 160)) - 80;
    const grad = ctx.createLinearGradient(0, y - 60, 0, y + 60);
    grad.addColorStop(0, 'rgba(64, 160, 255, 0)');
    grad.addColorStop(0.5, 'rgba(64, 160, 255, 0.09)');
    grad.addColorStop(1, 'rgba(64, 160, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y - 60, w, 120);

    const blink = 0.4 + 0.6 * (Math.sin(time * 3) > 0 ? 1 : 0.2);
    ctx.fillStyle = `rgba(120, 210, 255, ${blink * 0.5})`;
    ctx.fillRect(24, 24, 6, 6);
    ctx.fillRect(w - 30, h - 30, 6, 6);
  }

  // ---------------------------------------------------------------------- lava
  private buildLava(ctx: CanvasRenderingContext2D, rng: () => number): void {
    const { width: w, height: h } = this;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#080206');
    bg.addColorStop(0.5, '#1a0508');
    bg.addColorStop(0.82, '#360a09');
    bg.addColorStop(1, '#6b1408');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 4; i++) {
      const x = rng() * w;
      const y = h * (0.3 + rng() * 0.6);
      const r = Math.min(w, h) * (0.2 + rng() * 0.3);
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, 'rgba(255, 90, 20, 0.16)');
      glow.addColorStop(0.5, 'rgba(150, 20, 10, 0.07)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Grietas de lava
    for (let i = 0; i < 12; i++) {
      let x = rng() * w;
      let y = rng() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      const segments = 3 + Math.floor(rng() * 5);
      for (let s = 0; s < segments; s++) {
        x += (rng() - 0.5) * 140;
        y += (rng() - 0.5) * 90;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(255, ${90 + Math.floor(rng() * 70)}, 20, ${0.12 + rng() * 0.2})`;
      ctx.lineWidth = 1 + rng() * 1.6;
      ctx.stroke();
    }

    for (let i = 0; i < 34; i++) {
      this.embers.push({
        x: rng() * w,
        y: rng() * h,
        r: 0.8 + rng() * 2.2,
        speed: 20 + rng() * 55,
        drift: (rng() - 0.5) * 18,
        life: rng(),
      });
    }
  }

  private updateEmbers(dt: number): void {
    if (this.theme !== 'lava') return;
    for (const ember of this.embers) {
      ember.y -= ember.speed * dt;
      ember.x += ember.drift * dt;
      ember.life -= dt * 0.18;
      if (ember.life <= 0 || ember.y < -10) {
        ember.y = this.height + 8;
        ember.x = Math.random() * this.width;
        ember.life = 1;
      }
    }
  }

  private drawLava(ctx: CanvasRenderingContext2D): void {
    const { width: w, height: h, time } = this;
    const heat = ctx.createLinearGradient(0, h * 0.7, 0, h);
    heat.addColorStop(0, 'rgba(255, 60, 0, 0)');
    heat.addColorStop(1, `rgba(255, 78, 0, ${0.16 + Math.sin(time * 0.8) * 0.04})`);
    ctx.fillStyle = heat;
    ctx.fillRect(0, h * 0.7, w, h * 0.3);

    for (const ember of this.embers) {
      const alpha = Math.max(0, Math.min(1, ember.life)) * 0.7;
      ctx.fillStyle = `rgba(255, ${120 + Math.floor(alpha * 100)}, 40, ${alpha})`;
      ctx.beginPath();
      ctx.arc(ember.x, ember.y, ember.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ------------------------------------------------------------------- overlay
  private drawOverlayFx(ctx: CanvasRenderingContext2D): void {
    const { width: w, height: h } = this;
    if (this.scanCanvas) {
      if (!this.scanPattern) this.scanPattern = ctx.createPattern(this.scanCanvas, 'repeat');
      if (this.scanPattern) {
        ctx.save();
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = this.scanPattern;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }
    if (this.vignette) {
      ctx.save();
      ctx.fillStyle = this.vignette;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }
}

/** Exportado para tests de paletas/legibilidad si hiciera falta. */
export function themeAccent(theme: string): string {
  const map: Record<string, string> = {
    'retro-grid': '#39d5ff',
    synthwave: '#ff3d81',
    circuit: '#4dffa8',
    space: '#7c6cff',
    plasma: '#ff5fd2',
    aurora: '#4dffa8',
    hex: '#39d5ff',
    matrix: '#4dffa8',
    blueprint: '#40a0ff',
    lava: '#ff7b54',
  };
  return map[theme] ?? '#39d5ff';
}

/** Utilidad para generar un color de ladrillo con brillo controlado. */
export function brickGlow(color: string, alpha = 0.35): string {
  const { r, g, b } = hexToRgb(color);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export { withAlpha };
