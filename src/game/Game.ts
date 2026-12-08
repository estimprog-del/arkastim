import {
  BALL_BASE_SPEED,
  BALL_MAX_SPEED,
  BALL_MIN_VERTICAL_RATIO,
  BALL_RADIUS,
  BALL_SPEED_PER_LEVEL,
  BRICK_COLS,
  BRICK_COLORS,
  BRICK_GAP,
  BRICK_HEIGHT,
  BRICK_MARGIN_X,
  BRICK_TOP,
  FIXED_DT,
  MAX_BALLS,
  MAX_FRAME_DT,
  MAX_WORLD_HEIGHT,
  MIN_WORLD_HEIGHT,
  PADDLE_BASE_WIDTH,
  PADDLE_BOTTOM_MARGIN,
  PADDLE_HEIGHT,
  PADDLE_KEYBOARD_SPEED,
  PADDLE_WIDE_MULTIPLIER,
  POWERUP_DROP_CHANCE,
  POWERUP_DURATION,
  POWERUP_FALL_SPEED,
  POWERUP_ICON,
  POWERUP_LABEL,
  START_LIVES,
  WORLD_WIDTH,
} from './constants';
import { BackgroundRenderer } from './backgrounds';
import {
  circleRectHit,
  enforceMinVertical,
  normalizeSpeed,
  reflectVelocity,
  type CircleRectHit,
  type Rect,
} from './collision';
import { InputController, type PointerKind, type PointerPoint } from './input';
import { getLevel, LEVELS } from './levels';
import { clamp, rand, withAlpha } from './math';
import { ParticleSystem } from './particles';
import {
  loadProgress,
  saveHighScore,
  saveLastLevel,
  saveLevelScore,
  unlockLevel,
} from './progress';
import type {
  BallData,
  BrickData,
  FallingPowerUp,
  GameOverResult,
  GameState,
  HudSnapshot,
  LaserShot,
  LevelResult,
  PowerUpStatus,
  PowerUpType,
} from './types';
import type { SfxName } from './audio';

export interface GameCallbacks {
  onStateChange?: (state: GameState) => void;
  onHud?: (hud: HudSnapshot) => void;
  onLevelEnd?: (result: LevelResult) => void;
  onGameOver?: (result: GameOverResult) => void;
  onToast?: (message: string) => void;
  onSfx?: (name: SfxName) => void;
}

interface Paddle {
  x: number;
  y: number;
  w: number;
  vx: number;
}

const POWERUP_POOL: PowerUpType[] = [
  'wide',
  'wide',
  'wide',
  'multi',
  'multi',
  'laser',
  'laser',
  'fire',
  'fire',
  'magnet',
  'magnet',
  'life',
];

const POWERUP_COLORS: Record<PowerUpType, string> = {
  wide: '#39d5ff',
  multi: '#7c6cff',
  laser: '#4dffa8',
  fire: '#ff7b54',
  life: '#ff5fd2',
  magnet: '#ffc857',
};

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export class Game {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: GameCallbacks;
  private background = new BackgroundRenderer();
  private particles = new ParticleSystem();
  private input: InputController;
  private resizeObserver: ResizeObserver | null = null;

  private state: GameState = 'MENU';
  private levelIndex = 0;
  private score = 0;
  private highScore = 0;
  private lives = START_LIVES;
  private combo = 0;
  private multiplier = 1;
  private ballSpeed = BALL_BASE_SPEED;

  private bricks: BrickData[] = [];
  private balls: BallData[] = [];
  private fallingPowerUps: FallingPowerUp[] = [];
  private lasers: LaserShot[] = [];
  private paddle: Paddle = { x: WORLD_WIDTH / 2, y: 0, w: PADDLE_BASE_WIDTH, vx: 0 };
  private powerTimers = new Map<PowerUpType, number>();
  private laserCooldown = 0;

  private worldHeight = 640;
  private cssWidth = 960;
  private cssHeight = 640;
  private scaleX = 1;
  private scaleY = 1;
  private touchOffset = 0;

  private rafId = 0;
  private running = false;
  private resizeQueued = false;
  private lastTs = 0;
  private accumulator = 0;
  private elapsed = 0;
  private shake = 0;
  private flash = 0;
  private reducedMotion =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  private lastHudKey = '';

  constructor(canvas: HTMLCanvasElement, callbacks: GameCallbacks = {}) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D no disponible');
    this.ctx = ctx;
    this.callbacks = callbacks;

    const progress = loadProgress();
    this.highScore = progress.highScore;
    this.levelIndex = clamp(progress.lastLevel - 1, 0, LEVELS.length - 1);

    this.input = new InputController(canvas, (clientX, clientY) => this.mapPointer(clientX, clientY));
    this.input.onPointerDown = (point, kind) => this.handleAction(point, kind);
    this.input.onLaunchKey = () => this.handleAction();
    this.input.onPause = () => this.togglePause();
    this.input.setEnabled(false);

    this.background.setTheme(getLevel(this.levelIndex).theme);

    if (typeof ResizeObserver !== 'undefined') {
      const parent = canvas.parentElement;
      if (parent) {
        this.resizeObserver = new ResizeObserver(() => this.queueResize());
        this.resizeObserver.observe(parent);
      }
    }
    window.addEventListener('resize', this.onWindowResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.resize();
  }

  // ------------------------------------------------------------------ lifecycle
  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTs = 0;
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  destroy(): void {
    this.stop();
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.onWindowResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.input.destroy();
  }

  private onWindowResize = (): void => this.resize();

  private queueResize(): void {
    if (this.resizeQueued) return;
    this.resizeQueued = true;
    requestAnimationFrame(() => {
      this.resizeQueued = false;
      this.resize();
    });
  }

  private onVisibilityChange = (): void => {
    if (document.hidden && this.state === 'PLAYING') this.pause();
  };

  // -------------------------------------------------------------------- states
  getState(): GameState {
    return this.state;
  }

  private setState(state: GameState): void {
    if (this.state === state) return;
    this.state = state;
    this.input.setEnabled(state === 'PLAYING');
    if (state !== 'PLAYING') this.accumulator = 0;
    this.callbacks.onStateChange?.(state);
  }

  showMenu(): void {
    this.clearField();
    if (this.score > this.highScore) this.highScore = saveHighScore(this.score);
    const progress = loadProgress();
    this.highScore = Math.max(this.highScore, progress.highScore);
    this.levelIndex = clamp(progress.lastLevel - 1, 0, LEVELS.length - 1);
    this.background.setTheme(getLevel(this.levelIndex).theme);
    this.setState('MENU');
  }

  showLevelSelect(): void {
    this.background.setTheme(getLevel(this.levelIndex).theme);
    this.setState('LEVEL_SELECT');
  }

  previewLevel(index: number): void {
    const level = getLevel(clamp(index, 0, LEVELS.length - 1));
    this.background.setTheme(level.theme);
  }

  startCampaign(levelIndex = 0): void {
    this.score = 0;
    this.lives = START_LIVES;
    this.combo = 0;
    this.multiplier = 1;
    this.startLevel(levelIndex);
  }

  startLevel(index: number): void {
    this.levelIndex = clamp(index, 0, LEVELS.length - 1);
    const level = getLevel(this.levelIndex);
    this.background.setTheme(level.theme);
    this.buildBricks();
    this.resetField();
    this.ballSpeed = Math.min(BALL_MAX_SPEED, BALL_BASE_SPEED + this.levelIndex * BALL_SPEED_PER_LEVEL);
    this.spawnBall(true);
    saveLastLevel(level.id);
    this.setState('PLAYING');
    this.emitHud(true);
  }

  retryLevel(): void {
    this.score = 0;
    this.lives = START_LIVES;
    this.combo = 0;
    this.multiplier = 1;
    this.startLevel(this.levelIndex);
  }

  nextLevel(): void {
    if (this.levelIndex >= LEVELS.length - 1) {
      this.showMenu();
      return;
    }
    this.startLevel(this.levelIndex + 1);
  }

  pause(): void {
    if (this.state !== 'PLAYING') return;
    this.setState('PAUSED');
    this.callbacks.onSfx?.('pause');
  }

  resume(): void {
    if (this.state !== 'PAUSED') return;
    this.accumulator = 0;
    this.setState('PLAYING');
  }

  togglePause(): void {
    if (this.state === 'PLAYING') this.pause();
    else if (this.state === 'PAUSED') this.resume();
  }

  private clearField(): void {
    this.bricks = [];
    this.balls = [];
    this.fallingPowerUps = [];
    this.lasers = [];
    this.powerTimers.clear();
    this.particles.clear();
    this.paddle.w = PADDLE_BASE_WIDTH;
  }

  private resetField(): void {
    this.balls = [];
    this.fallingPowerUps = [];
    this.lasers = [];
    this.powerTimers.clear();
    this.particles.clear();
    this.combo = 0;
    this.multiplier = 1;
    this.shake = 0;
    this.flash = 0;
    this.laserCooldown = 0;
    this.paddle.w = PADDLE_BASE_WIDTH;
    this.paddle.x = clamp(this.paddle.x, this.paddle.w / 2 + 8, WORLD_WIDTH - this.paddle.w / 2 - 8);
    this.paddle.vx = 0;
    this.lastHudKey = '';
  }

  // ---------------------------------------------------------------------- loop
  private frame = (timestamp: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.frame);

    if (this.lastTs === 0) this.lastTs = timestamp;
    const dt = clamp((timestamp - this.lastTs) / 1000, 0, MAX_FRAME_DT);
    this.lastTs = timestamp;
    this.elapsed += dt;

    this.background.update(dt);
    this.particles.update(dt);
    this.shake = Math.max(0, this.shake - dt * 38);
    this.flash = Math.max(0, this.flash - dt * 3.2);

    if (this.state === 'PLAYING') {
      this.accumulator += dt;
      let steps = 0;
      while (this.accumulator >= FIXED_DT && steps < 240) {
        this.updatePlay(FIXED_DT);
        this.accumulator -= FIXED_DT;
        steps++;
        if (this.state !== 'PLAYING') break;
      }
    } else {
      this.accumulator = 0;
    }

    if (this.state === 'PLAYING') this.updateTrails(dt);
    this.render();
    this.emitHud();
  };

  private updateTrails(dt: number): void {
    for (const ball of this.balls) {
      for (const trail of ball.trail) trail.a -= dt * 3.6;
      let write = 0;
      for (let read = 0; read < ball.trail.length; read++) {
        const trail = ball.trail[read];
        if (trail && trail.a > 0.05) {
          ball.trail[write] = trail;
          write++;
        }
      }
      ball.trail.length = write;
      if (ball.trail.length < 10) ball.trail.push({ x: ball.x, y: ball.y, a: 0.5 });
    }
  }

  private updatePlay(dt: number): void {
    this.updatePaddle(dt);
    this.updatePowerTimers(dt);
    this.updateBalls(dt);
    this.updatePowerUps(dt);
    this.updateLasers(dt);
    for (const brick of this.bricks) {
      if (brick.flash > 0) brick.flash = Math.max(0, brick.flash - dt);
    }
    if (this.balls.length === 0) this.loseLife();
  }

  // -------------------------------------------------------------------- paddle
  private updatePaddle(dt: number): void {
    const half = this.paddle.w / 2;
    const prev = this.paddle.x;

    if (this.input.left || this.input.right) {
      const dir = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
      this.paddle.x += dir * PADDLE_KEYBOARD_SPEED * dt;
    } else if (this.input.pointerSeen) {
      const target =
        this.input.pointerKind === 'mouse' || this.input.pointerDown
          ? this.input.pointerX + (this.input.pointerKind === 'mouse' ? 0 : this.touchOffset)
          : null;
      if (target !== null) this.paddle.x = target;
    }

    this.paddle.x = clamp(this.paddle.x, half + 8, WORLD_WIDTH - half - 8);
    this.paddle.y = this.worldHeight - PADDLE_BOTTOM_MARGIN;
    this.paddle.vx = clamp((this.paddle.x - prev) / Math.max(dt, 1e-5), -1400, 1400);

    const targetW = this.powerTimers.has('wide') ? PADDLE_BASE_WIDTH * PADDLE_WIDE_MULTIPLIER : PADDLE_BASE_WIDTH;
    this.paddle.w += (targetW - this.paddle.w) * Math.min(1, dt * 10);
    this.paddle.x = clamp(this.paddle.x, this.paddle.w / 2 + 8, WORLD_WIDTH - this.paddle.w / 2 - 8);
  }

  private handleAction(point?: PointerPoint, kind?: PointerKind): void {
    if (this.state !== 'PLAYING') return;
    if (point && kind && kind !== 'mouse') {
      this.touchOffset = clamp(this.paddle.x - point.x, -this.paddle.w * 0.7, this.paddle.w * 0.7);
    }
    const hasStuck = this.balls.some((ball) => ball.stuck);
    if (hasStuck) {
      this.launchBalls();
      return;
    }
    if (this.powerTimers.has('laser')) this.shootLaser();
  }

  private launchBalls(): void {
    const speed = this.currentBallSpeed();
    let launched = false;
    for (const ball of this.balls) {
      if (!ball.stuck) continue;
      const offset = clamp(ball.stuckOffset / Math.max(1, this.paddle.w / 2), -1, 1);
      const angle = offset * 0.85;
      ball.stuck = false;
      ball.vx = Math.sin(angle) * speed;
      ball.vy = -Math.cos(angle) * speed;
      [ball.vx, ball.vy] = enforceMinVertical(ball.vx, ball.vy, BALL_MIN_VERTICAL_RATIO);
      launched = true;
    }
    if (launched) {
      this.callbacks.onSfx?.('launch');
      this.paddle.vx *= 0.5;
    }
  }

  private currentBallSpeed(): number {
    return this.ballSpeed;
  }

  // ---------------------------------------------------------------------- balls
  private spawnBall(stuck: boolean): void {
    const speed = this.currentBallSpeed();
    this.balls.push({
      x: this.paddle.x,
      y: this.paddle.y - BALL_RADIUS - 4,
      vx: 0,
      vy: -speed,
      r: BALL_RADIUS,
      stuck,
      stuckOffset: 0,
      trail: [],
      idleTimer: 0,
      idleX: this.paddle.x,
      idleY: this.paddle.y,
    });
  }

  private updateBalls(dt: number): void {
    const fire = this.powerTimers.has('fire');
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i];
      if (!ball) continue;

      if (ball.stuck) {
        ball.x = clamp(this.paddle.x + ball.stuckOffset, ball.r, WORLD_WIDTH - ball.r);
        ball.y = this.paddle.y - ball.r - 5;
        continue;
      }

      ball.idleTimer += dt;
      if (Math.hypot(ball.x - ball.idleX, ball.y - ball.idleY) > 26) {
        ball.idleX = ball.x;
        ball.idleY = ball.y;
        ball.idleTimer = 0;
      }
      if (ball.idleTimer > 2.1) this.nudgeBall(ball);

      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      this.collideWalls(ball);
      this.collideBricks(ball, fire);
      this.collidePaddle(ball);

      if (fire && Math.random() < 0.7) {
        this.particles.spawnTrail(ball.x + rand(-4, 4), ball.y + rand(-4, 4), Math.random() > 0.5 ? '#ff7b54' : '#ffc857');
      }

      if (ball.y - ball.r > this.worldHeight + 20) {
        this.balls.splice(i, 1);
      }
    }
  }

  private nudgeBall(ball: BallData): void {
    const speed = Math.hypot(ball.vx, ball.vy) || this.currentBallSpeed();
    const angle = Math.atan2(ball.vy, ball.vx) + rand(0.5, 1.1) * (Math.random() > 0.5 ? 1 : -1);
    ball.vx = Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed;
    [ball.vx, ball.vy] = enforceMinVertical(ball.vx, ball.vy, BALL_MIN_VERTICAL_RATIO);
    ball.x += ball.vx * 0.01;
    ball.y += ball.vy * 0.01;
    ball.idleTimer = 0;
    ball.idleX = ball.x;
    ball.idleY = ball.y;
  }

  private collideWalls(ball: BallData): void {
    let bounced = false;
    if (ball.x - ball.r < 0) {
      ball.x = ball.r;
      ball.vx = Math.abs(ball.vx);
      bounced = true;
    } else if (ball.x + ball.r > WORLD_WIDTH) {
      ball.x = WORLD_WIDTH - ball.r;
      ball.vx = -Math.abs(ball.vx);
      bounced = true;
    }
    if (ball.y - ball.r < 0) {
      ball.y = ball.r;
      ball.vy = Math.abs(ball.vy);
      bounced = true;
    }
    if (bounced) {
      [ball.vx, ball.vy] = enforceMinVertical(ball.vx, ball.vy, BALL_MIN_VERTICAL_RATIO);
      this.callbacks.onSfx?.('bounce');
    }
  }

  private collidePaddle(ball: BallData): void {
    if (ball.vy <= 0) return;
    const rect: Rect = {
      x: this.paddle.x - this.paddle.w / 2,
      y: this.paddle.y,
      w: this.paddle.w,
      h: PADDLE_HEIGHT,
    };
    const hit = circleRectHit(ball.x, ball.y, ball.r, rect);
    if (!hit) return;

    if (hit.ny < -0.25) {
      ball.y = rect.y - ball.r - 0.2;
      const offset = clamp((ball.x - this.paddle.x) / (this.paddle.w / 2), -1, 1);
      const angle = offset * (Math.PI / 3);
      const speed = Math.max(this.currentBallSpeed(), Math.hypot(ball.vx, ball.vy));
      ball.vx = Math.sin(angle) * speed + this.paddle.vx * 0.1;
      ball.vy = -Math.cos(angle) * speed;
      [ball.vx, ball.vy] = normalizeSpeed(ball.vx, ball.vy, speed);
      [ball.vx, ball.vy] = enforceMinVertical(ball.vx, ball.vy, BALL_MIN_VERTICAL_RATIO);
      if (this.powerTimers.has('magnet')) {
        ball.stuck = true;
        ball.stuckOffset = clamp(ball.x - this.paddle.x, -this.paddle.w / 2 + 10, this.paddle.w / 2 - 10);
      }
      this.combo = 0;
      this.multiplier = 1;
      this.callbacks.onSfx?.('bounce');
    } else {
      ball.x += hit.nx * (hit.penetration + 0.2);
      ball.y += hit.ny * (hit.penetration + 0.2);
      const dot = ball.vx * hit.nx + ball.vy * hit.ny;
      if (dot < 0) {
        [ball.vx, ball.vy] = reflectVelocity(ball.vx, ball.vy, hit.nx, hit.ny);
        [ball.vx, ball.vy] = enforceMinVertical(ball.vx, ball.vy, BALL_MIN_VERTICAL_RATIO);
      }
    }
  }

  private collideBricks(ball: BallData, fire: boolean): void {
    let best: { brick: BrickData; hit: CircleRectHit } | null = null;

    for (const brick of this.bricks) {
      if (!brick.alive) continue;
      if (
        ball.x + ball.r < brick.x ||
        ball.x - ball.r > brick.x + brick.w ||
        ball.y + ball.r < brick.y ||
        ball.y - ball.r > brick.y + brick.h
      ) {
        continue;
      }
      const hit = circleRectHit(ball.x, ball.y, ball.r, brick);
      if (hit && (!best || hit.penetration > best.hit.penetration)) {
        best = { brick, hit };
      }
    }

    if (!best) return;
    const { brick, hit } = best;

    if (fire && brick.type !== 'indestructible') {
      this.damageBrick(brick);
      return;
    }

    ball.x += hit.nx * (hit.penetration + 0.3);
    ball.y += hit.ny * (hit.penetration + 0.3);
    const dot = ball.vx * hit.nx + ball.vy * hit.ny;
    if (dot < 0) {
      [ball.vx, ball.vy] = reflectVelocity(ball.vx, ball.vy, hit.nx, hit.ny);
      [ball.vx, ball.vy] = normalizeSpeed(ball.vx, ball.vy, Math.hypot(ball.vx, ball.vy));
      [ball.vx, ball.vy] = enforceMinVertical(ball.vx, ball.vy, BALL_MIN_VERTICAL_RATIO);
    }

    if (brick.type === 'indestructible') {
      this.particles.spawnBurst(ball.x, ball.y, '#9db4d8', 4, { speed: 90, size: 2, life: 0.3 });
      this.callbacks.onSfx?.('bounce');
      return;
    }
    this.damageBrick(brick);
  }

  // --------------------------------------------------------------------- bricks
  private buildBricks(): void {
    const level = getLevel(this.levelIndex);
    this.bricks = [];
    const rows = level.rows.length;
    const usable = WORLD_WIDTH - BRICK_MARGIN_X * 2;
    const brickW = (usable - BRICK_GAP * (BRICK_COLS - 1)) / BRICK_COLS;

    for (let row = 0; row < rows; row++) {
      const line = level.rows[row] ?? '';
      for (let col = 0; col < BRICK_COLS; col++) {
        const symbol = line[col] ?? '.';
        if (symbol === '.') continue;
        const x = BRICK_MARGIN_X + col * (brickW + BRICK_GAP);
        const y = BRICK_TOP + row * (BRICK_HEIGHT + BRICK_GAP);
        let type: BrickData['type'] = 'normal';
        let hp = 1;
        let color: string = BRICK_COLORS.normal[0] ?? '#39d5ff';
        if (symbol >= '1' && symbol <= '5') {
          const index = Number(symbol) - 1;
          color = BRICK_COLORS.normal[index % BRICK_COLORS.normal.length] ?? '#39d5ff';
        } else if (symbol === 'R') {
          type = 'reinforced';
          hp = 2;
          color = BRICK_COLORS.reinforced;
        } else if (symbol === 'S') {
          type = 'strong';
          hp = 3;
          color = BRICK_COLORS.strong;
        } else if (symbol === 'X') {
          type = 'indestructible';
          hp = 999;
          color = BRICK_COLORS.indestructible;
        } else if (symbol === 'E') {
          type = 'explosive';
          hp = 1;
          color = BRICK_COLORS.explosive;
        }
        this.bricks.push({
          col,
          row,
          x,
          y,
          w: brickW,
          h: BRICK_HEIGHT,
          type,
          hp,
          maxHp: hp,
          color,
          alive: true,
          flash: 0,
        });
      }
    }
  }

  private addShake(amount: number): void {
    if (this.reducedMotion) return;
    this.shake = Math.max(this.shake, amount);
  }

  private damageBrick(brick: BrickData): void {
    if (!brick.alive || brick.type === 'indestructible') return;
    brick.hp -= 1;
    brick.flash = 0.16;
    if (brick.hp <= 0) {
      this.destroyBrick(brick);
      return;
    }
    this.callbacks.onSfx?.('brick');
    this.particles.spawnBurst(brick.x + brick.w / 2, brick.y + brick.h / 2, brick.color, 5, {
      speed: 120,
      size: 2.4,
      life: 0.35,
    });
    this.addShake(1.5);
  }

  private destroyBrick(brick: BrickData, chain = 0): void {
    if (!brick.alive) return;
    brick.alive = false;
    const cx = brick.x + brick.w / 2;
    const cy = brick.y + brick.h / 2;

    this.combo += 1;
    this.multiplier = Math.min(5, 1 + Math.floor(this.combo / 6) * 0.5);
    this.score += Math.round(50 * this.multiplier);

    this.particles.spawnBurst(cx, cy, brick.color, 14, { speed: 210, size: 3.2, life: 0.55 });
    this.particles.spawnRing(cx, cy, brick.color, 18);
    this.addShake(2.4);
    this.callbacks.onSfx?.('break');
    this.maybeDropPowerUp(cx, cy);

    if (brick.type === 'explosive') {
      this.callbacks.onSfx?.('explosion');
      this.addShake(11);
      this.flash = Math.max(this.flash, 0.14);
      this.particles.spawnRing(cx, cy, '#ff4d6d', 42);
      const radius = 145;
      for (const other of this.bricks) {
        if (!other.alive || other === brick || other.type === 'indestructible') continue;
        const ox = other.x + other.w / 2;
        const oy = other.y + other.h / 2;
        if (Math.hypot(ox - cx, oy - cy) > radius) continue;
        if (other.type === 'explosive' && chain < 4) this.destroyBrick(other, chain + 1);
        else this.damageBrick(other);
      }
    }

    this.checkLevelComplete();
  }

  private maybeDropPowerUp(x: number, y: number): void {
    if (Math.random() > POWERUP_DROP_CHANCE) return;
    if (this.fallingPowerUps.length >= 4) return;
    const type = POWERUP_POOL[Math.floor(Math.random() * POWERUP_POOL.length)] ?? 'wide';
    this.fallingPowerUps.push({
      x,
      y,
      vy: POWERUP_FALL_SPEED,
      type,
      phase: Math.random() * Math.PI * 2,
      alive: true,
    });
  }

  private checkLevelComplete(): void {
    if (this.state !== 'PLAYING') return;
    const pending = this.bricks.some((brick) => brick.alive && brick.type !== 'indestructible');
    if (!pending) this.completeLevel();
  }

  private completeLevel(): void {
    const level = getLevel(this.levelIndex);
    const isVictory = this.levelIndex >= LEVELS.length - 1;
    const previousHigh = this.highScore;
    this.highScore = saveHighScore(this.score);
    saveLevelScore(level.id, this.score);
    unlockLevel(level.id);
    this.balls = [];
    this.fallingPowerUps = [];
    this.lasers = [];
    this.powerTimers.clear();
    const result: LevelResult = {
      level: level.id,
      levelName: level.name,
      score: this.score,
      highScore: this.highScore,
      isNewRecord: this.score > previousHigh,
      isVictory,
      lives: this.lives,
    };
    this.setState(isVictory ? 'VICTORY' : 'LEVEL_COMPLETE');
    saveLastLevel(Math.min(LEVELS.length, level.id + 1));
    this.callbacks.onSfx?.('levelClear');
    this.callbacks.onLevelEnd?.(result);
  }

  private loseLife(): void {
    if (this.state !== 'PLAYING') return;
    this.lives -= 1;
    this.combo = 0;
    this.multiplier = 1;
    this.balls = [];
    this.fallingPowerUps = [];
    this.lasers = [];
    this.powerTimers.clear();
    this.paddle.w = PADDLE_BASE_WIDTH;
    this.addShake(14);
    this.callbacks.onSfx?.('lose');

    if (this.lives <= 0) {
      this.finishGameOver();
      return;
    }
    this.callbacks.onToast?.(`¡Vida perdida! Quedan ${this.lives}`);
    this.spawnBall(true);
  }

  private finishGameOver(): void {
    if (this.state !== 'PLAYING') return;
    const level = getLevel(this.levelIndex);
    const previousHigh = this.highScore;
    this.highScore = saveHighScore(this.score);
    saveLevelScore(level.id, this.score);
    const result: GameOverResult = {
      level: level.id,
      levelName: level.name,
      score: this.score,
      highScore: this.highScore,
      isNewRecord: this.score > previousHigh,
    };
    this.balls = [];
    this.powerTimers.clear();
    this.setState('GAME_OVER');
    this.callbacks.onSfx?.('gameover');
    this.callbacks.onGameOver?.(result);
  }

  // ------------------------------------------------------------------ powerups
  private updatePowerTimers(dt: number): void {
    for (const [type, remaining] of this.powerTimers) {
      const next = remaining - dt;
      if (next <= 0) this.powerTimers.delete(type);
      else this.powerTimers.set(type, next);
    }
    this.laserCooldown = Math.max(0, this.laserCooldown - dt);
  }

  private updatePowerUps(dt: number): void {
    if (this.fallingPowerUps.length === 0) return;
    const paddleRect: Rect = {
      x: this.paddle.x - this.paddle.w / 2,
      y: this.paddle.y,
      w: this.paddle.w,
      h: PADDLE_HEIGHT,
    };
    for (const item of this.fallingPowerUps) {
      item.y += item.vy * dt;
      item.phase += dt * 4;
      if (item.y > this.worldHeight + 40) item.alive = false;
      if (!item.alive) continue;
      if (circleRectHit(item.x, item.y, 14, paddleRect)) {
        item.alive = false;
        this.applyPowerUp(item.type);
      }
    }
    this.fallingPowerUps = this.fallingPowerUps.filter((item) => item.alive);
  }

  private applyPowerUp(type: PowerUpType): void {
    switch (type) {
      case 'life':
        this.lives = Math.min(9, this.lives + 1);
        this.callbacks.onSfx?.('life');
        break;
      case 'multi':
        this.spawnMultiball();
        this.callbacks.onSfx?.('powerup');
        break;
      case 'wide':
        this.powerTimers.set('wide', POWERUP_DURATION.wide ?? 16);
        this.callbacks.onSfx?.('powerup');
        break;
      case 'laser':
        this.powerTimers.set('laser', POWERUP_DURATION.laser ?? 14);
        this.callbacks.onSfx?.('powerup');
        break;
      case 'fire':
        this.powerTimers.set('fire', POWERUP_DURATION.fire ?? 11);
        this.callbacks.onSfx?.('powerup');
        break;
      case 'magnet':
        this.powerTimers.set('magnet', POWERUP_DURATION.magnet ?? 14);
        this.callbacks.onSfx?.('powerup');
        break;
    }
    this.particles.spawnBurst(this.paddle.x, this.paddle.y - 10, POWERUP_COLORS[type], 16, {
      speed: 200,
      size: 3,
      life: 0.6,
    });
    this.callbacks.onToast?.(POWERUP_LABEL[type] ?? type.toUpperCase());
    this.emitHud(true);
  }

  private spawnMultiball(): void {
    const sources = this.balls.slice(0, 2);
    for (const source of sources) {
      for (const offset of [0.5, -0.5]) {
        if (this.balls.length >= MAX_BALLS) return;
        const speed = this.currentBallSpeed();
        const base = source.stuck ? -Math.PI / 2 : Math.atan2(source.vy, source.vx);
        const angle = base + offset;
        let vx = Math.cos(angle) * speed;
        let vy = Math.sin(angle) * speed;
        [vx, vy] = enforceMinVertical(vx, vy, BALL_MIN_VERTICAL_RATIO);
        this.balls.push({
          x: source.x,
          y: source.y - 6,
          vx,
          vy,
          r: BALL_RADIUS,
          stuck: false,
          stuckOffset: 0,
          trail: [],
          idleTimer: 0,
          idleX: source.x,
          idleY: source.y,
        });
      }
    }
  }

  private shootLaser(): void {
    if (!this.powerTimers.has('laser') || this.laserCooldown > 0) return;
    this.laserCooldown = 0.2;
    const y = this.paddle.y - 12;
    this.lasers.push({ x: this.paddle.x - this.paddle.w * 0.36, y, vy: -760, alive: true });
    this.lasers.push({ x: this.paddle.x + this.paddle.w * 0.36, y, vy: -760, alive: true });
    this.callbacks.onSfx?.('laser');
  }

  private updateLasers(dt: number): void {
    if (this.lasers.length === 0) return;
    for (const shot of this.lasers) {
      shot.y += shot.vy * dt;
      if (shot.y < -30) shot.alive = false;
      if (!shot.alive) continue;
      const hitRect: Rect = { x: shot.x - 2, y: shot.y - 10, w: 4, h: 20 };
      for (const brick of this.bricks) {
        if (!brick.alive) continue;
        if (
          hitRect.x > brick.x + brick.w ||
          hitRect.x + hitRect.w < brick.x ||
          hitRect.y > brick.y + brick.h ||
          hitRect.y + hitRect.h < brick.y
        ) {
          continue;
        }
        shot.alive = false;
        if (brick.type === 'indestructible') {
          this.particles.spawnBurst(shot.x, shot.y, '#9db4d8', 4, { speed: 80, size: 2 });
          this.callbacks.onSfx?.('bounce');
        } else {
          this.damageBrick(brick);
        }
        break;
      }
    }
    this.lasers = this.lasers.filter((shot) => shot.alive);
  }

  // --------------------------------------------------------------------- render
  private render(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);
    this.background.draw(ctx);

    ctx.save();
    if (!this.reducedMotion && this.shake > 0.1) {
      ctx.translate(rand(-this.shake, this.shake) * 0.35, rand(-this.shake, this.shake) * 0.35);
    }

    for (const brick of this.bricks) {
      if (brick.alive) this.drawBrick(ctx, brick);
    }
    for (const item of this.fallingPowerUps) this.drawPowerUp(ctx, item);
    for (const shot of this.lasers) this.drawLaser(ctx, shot);
    this.drawPaddle(ctx);
    for (const ball of this.balls) this.drawBall(ctx, ball);
    this.particles.draw(ctx);
    ctx.restore();

    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.35, this.flash)})`;
      ctx.fillRect(0, 0, WORLD_WIDTH, this.worldHeight);
    }
  }

  private drawBrick(ctx: CanvasRenderingContext2D, brick: BrickData): void {
    const { x, y, w, h, color } = brick;
    ctx.save();
    roundedRect(ctx, x, y, w, h, 5);
    ctx.fillStyle = withAlpha(color, 0.18);
    ctx.fill();

    const inner = ctx.createLinearGradient(0, y, 0, y + h);
    inner.addColorStop(0, withAlpha(color, 0.95));
    inner.addColorStop(0.5, withAlpha(color, 0.6));
    inner.addColorStop(1, withAlpha(color, 0.24));
    roundedRect(ctx, x + 1.5, y + 1.5, w - 3, h - 3, 4);
    ctx.fillStyle = inner;
    ctx.fill();

    ctx.strokeStyle = withAlpha(color, 0.9);
    ctx.lineWidth = 1.2;
    roundedRect(ctx, x + 1.5, y + 1.5, w - 3, h - 3, 4);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(x + 5, y + 3.5, Math.max(0, w - 10), 1.6);

    if (brick.type === 'indestructible') {
      ctx.strokeStyle = 'rgba(10, 18, 30, 0.5)';
      ctx.lineWidth = 1;
      for (let i = -h; i < w; i += 8) {
        ctx.beginPath();
        ctx.moveTo(x + i, y + h);
        ctx.lineTo(x + i + h, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(220, 235, 255, 0.45)';
      for (const [bx, by] of [
        [x + 5, y + 5],
        [x + w - 5, y + 5],
        [x + 5, y + h - 5],
        [x + w - 5, y + h - 5],
      ] as Array<[number, number]>) {
        ctx.beginPath();
        ctx.arc(bx, by, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (brick.hp < brick.maxHp) {
      ctx.strokeStyle = 'rgba(5, 10, 20, 0.6)';
      ctx.lineWidth = 1.2;
      const seed = brick.col * 13 + brick.row * 7;
      for (let i = 0; i < brick.maxHp - brick.hp + 1; i++) {
        const sx = x + ((seed * (i + 2)) % Math.max(1, w - 12)) + 6;
        const sy = y + 4 + ((seed * (i + 3)) % Math.max(1, h - 10));
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 5, sy + 5);
        ctx.lineTo(sx + 1, sy + 10);
        ctx.stroke();
      }
    }

    if (brick.type === 'explosive') {
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 6 + brick.col);
      ctx.fillStyle = `rgba(255, 240, 220, ${0.5 + pulse * 0.4})`;
      ctx.font = `bold ${Math.round(h * 0.6)}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✸', x + w / 2, y + h / 2 + 1);
    }

    if (brick.flash > 0) {
      roundedRect(ctx, x, y, w, h, 5);
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.8, brick.flash * 4)})`;
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPaddle(ctx: CanvasRenderingContext2D): void {
    const { x, y, w } = this.paddle;
    const left = x - w / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(57, 213, 255, 0.7)';
    ctx.shadowBlur = 16;
    const grad = ctx.createLinearGradient(0, y, 0, y + PADDLE_HEIGHT);
    grad.addColorStop(0, '#eafcff');
    grad.addColorStop(0.35, '#7ce9ff');
    grad.addColorStop(0.7, '#2aa7ff');
    grad.addColorStop(1, '#1757c9');
    roundedRect(ctx, left, y, w, PADDLE_HEIGHT, PADDLE_HEIGHT / 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1;
    roundedRect(ctx, left + 1, y + 1, w - 2, PADDLE_HEIGHT - 2, (PADDLE_HEIGHT - 2) / 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(left + w * 0.25, y + 4, w * 0.5, 2);

    if (this.powerTimers.has('laser')) {
      ctx.fillStyle = '#4dffa8';
      for (const side of [-1, 1]) {
        const cx = x + side * w * 0.36;
        roundedRect(ctx, cx - 3, y - 7, 6, 9, 2);
        ctx.fill();
      }
    }
    if (this.powerTimers.has('magnet')) {
      const pulse = 0.3 + 0.25 * Math.sin(this.elapsed * 8);
      ctx.strokeStyle = `rgba(255, 200, 87, ${pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y - 4, w * 0.34, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBall(ctx: CanvasRenderingContext2D, ball: BallData): void {
    const fire = this.powerTimers.has('fire');
    const color = fire ? '#ff7b54' : '#39d5ff';
    ctx.save();
    for (const trail of ball.trail) {
      ctx.fillStyle = withAlpha(color, trail.a * 0.4);
      ctx.beginPath();
      ctx.arc(trail.x, trail.y, ball.r * (0.3 + trail.a), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowColor = color;
    ctx.shadowBlur = fire ? 22 : 14;
    const grad = ctx.createRadialGradient(
      ball.x - ball.r * 0.3,
      ball.y - ball.r * 0.35,
      1,
      ball.x,
      ball.y,
      ball.r,
    );
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.45, fire ? '#ffc857' : '#aef4ff');
    grad.addColorStop(1, color);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawPowerUp(ctx: CanvasRenderingContext2D, item: FallingPowerUp): void {
    const color = POWERUP_COLORS[item.type];
    const wobble = Math.sin(item.phase) * 0.08;
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(wobble);
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    roundedRect(ctx, -16, -11, 32, 22, 7);
    const grad = ctx.createLinearGradient(0, -11, 0, 11);
    grad.addColorStop(0, withAlpha(color, 0.95));
    grad.addColorStop(1, withAlpha(color, 0.45));
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1;
    roundedRect(ctx, -16, -11, 32, 22, 7);
    ctx.stroke();
    ctx.fillStyle = '#08111c';
    ctx.font = 'bold 12px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(POWERUP_ICON[item.type] ?? '?', 0, 1);
    ctx.restore();
  }

  private drawLaser(ctx: CanvasRenderingContext2D, shot: LaserShot): void {
    const grad = ctx.createLinearGradient(0, shot.y + 18, 0, shot.y - 10);
    grad.addColorStop(0, 'rgba(77, 255, 168, 0)');
    grad.addColorStop(0.5, 'rgba(77, 255, 168, 0.9)');
    grad.addColorStop(1, 'rgba(230, 255, 245, 1)');
    ctx.save();
    ctx.shadowColor = '#4dffa8';
    ctx.shadowBlur = 10;
    ctx.fillStyle = grad;
    ctx.fillRect(shot.x - 2, shot.y - 10, 4, 30);
    ctx.restore();
  }

  // ------------------------------------------------------------------------ HUD
  private emitHud(force = false): void {
    const powerups: PowerUpStatus[] = [];
    for (const [type, remaining] of this.powerTimers) {
      powerups.push({
        type,
        remaining: Math.ceil(remaining),
        duration: POWERUP_DURATION[type] ?? 10,
      });
    }
    const snapshot: HudSnapshot = {
      score: this.score,
      highScore: Math.max(this.highScore, this.score),
      lives: this.lives,
      level: this.levelIndex + 1,
      levelName: getLevel(this.levelIndex).name,
      combo: this.combo,
      multiplier: this.multiplier,
      powerups,
      laserReady: this.powerTimers.has('laser') && this.laserCooldown <= 0,
    };
    const key = `${snapshot.score}|${snapshot.highScore}|${snapshot.lives}|${snapshot.level}|${snapshot.combo}|${snapshot.multiplier}|${powerups.map((p) => `${p.type}${p.remaining}`).join(',')}|${snapshot.laserReady}`;
    if (!force && key === this.lastHudKey) return;
    this.lastHudKey = key;
    this.callbacks.onHud?.(snapshot);
  }

  // ---------------------------------------------------------------------- layout
  private mapPointer(clientX: number, clientY: number): PointerPoint {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * WORLD_WIDTH,
      y: ((clientY - rect.top) / rect.height) * this.worldHeight,
    };
  }

  private resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const availW = rect.width > 0 ? rect.width : 480;
    const availH = rect.height > 0 ? rect.height : 320;

    let worldH = (availH / availW) * WORLD_WIDTH;
    worldH = clamp(worldH, MIN_WORLD_HEIGHT, MAX_WORLD_HEIGHT);
    this.worldHeight = Math.round(worldH);

    const aspect = WORLD_WIDTH / this.worldHeight;
    let cssW = availW;
    let cssH = cssW / aspect;
    if (cssH > availH) {
      cssH = availH;
      cssW = cssH * aspect;
    }
    this.cssWidth = Math.max(1, Math.floor(cssW));
    this.cssHeight = Math.max(1, Math.floor(cssH));

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.style.width = `${this.cssWidth}px`;
    this.canvas.style.height = `${this.cssHeight}px`;
    this.canvas.width = Math.max(2, Math.round(this.cssWidth * dpr));
    this.canvas.height = Math.max(2, Math.round(this.cssHeight * dpr));
    this.scaleX = this.canvas.width / WORLD_WIDTH;
    this.scaleY = this.canvas.height / this.worldHeight;

    this.background.resize(WORLD_WIDTH, this.worldHeight);
    this.paddle.y = this.worldHeight - PADDLE_BOTTOM_MARGIN;
    this.paddle.x = clamp(this.paddle.x, this.paddle.w / 2 + 8, WORLD_WIDTH - this.paddle.w / 2 - 8);
    for (const ball of this.balls) {
      if (ball.stuck) {
        ball.x = clamp(this.paddle.x + ball.stuckOffset, ball.r, WORLD_WIDTH - ball.r);
        ball.y = this.paddle.y - ball.r - 5;
      }
    }
    this.render();
  }
}
