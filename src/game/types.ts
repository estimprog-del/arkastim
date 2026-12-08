export type GameState =
  | 'MENU'
  | 'LEVEL_SELECT'
  | 'PLAYING'
  | 'PAUSED'
  | 'GAME_OVER'
  | 'LEVEL_COMPLETE'
  | 'VICTORY';

export type PowerUpType = 'wide' | 'multi' | 'laser' | 'fire' | 'life' | 'magnet';

export interface PowerUpStatus {
  type: PowerUpType;
  remaining: number;
  duration: number;
}

export interface HudSnapshot {
  score: number;
  highScore: number;
  lives: number;
  level: number;
  levelName: string;
  combo: number;
  multiplier: number;
  powerups: PowerUpStatus[];
  laserReady: boolean;
}

export interface LevelResult {
  level: number;
  levelName: string;
  score: number;
  highScore: number;
  isNewRecord: boolean;
  isVictory: boolean;
  lives: number;
}

export interface GameOverResult {
  level: number;
  levelName: string;
  score: number;
  highScore: number;
  isNewRecord: boolean;
}

export interface LevelMeta {
  id: number;
  name: string;
  subtitle: string;
  difficulty: number;
  theme: string;
}

export interface BrickData {
  col: number;
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
  type: 'normal' | 'reinforced' | 'strong' | 'indestructible' | 'explosive';
  hp: number;
  maxHp: number;
  color: string;
  alive: boolean;
  flash: number;
}

export interface BallData {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  stuck: boolean;
  stuckOffset: number;
  trail: Array<{ x: number; y: number; a: number }>;
  idleTimer: number;
  idleX: number;
  idleY: number;
}

export interface FallingPowerUp {
  x: number;
  y: number;
  vy: number;
  type: PowerUpType;
  phase: number;
  alive: boolean;
}

export interface LaserShot {
  x: number;
  y: number;
  vy: number;
  alive: boolean;
}
