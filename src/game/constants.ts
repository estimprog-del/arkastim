export const WORLD_WIDTH = 960;
export const MIN_WORLD_HEIGHT = 560;
export const MAX_WORLD_HEIGHT = 1200;

export const FIXED_DT = 1 / 240;
export const MAX_FRAME_DT = 0.05;

export const BALL_RADIUS = 8;
export const BALL_BASE_SPEED = 430;
export const BALL_SPEED_PER_LEVEL = 22;
export const BALL_MAX_SPEED = 940;
export const BALL_MIN_VERTICAL_RATIO = 0.18;

export const PADDLE_HEIGHT = 18;
export const PADDLE_BASE_WIDTH = 150;
export const PADDLE_WIDE_MULTIPLIER = 1.65;
export const PADDLE_BOTTOM_MARGIN = 62;
export const PADDLE_KEYBOARD_SPEED = 760;

export const BRICK_COLS = 12;
export const BRICK_MARGIN_X = 46;
export const BRICK_GAP = 5;
export const BRICK_HEIGHT = 26;
export const BRICK_TOP = 68;

export const START_LIVES = 3;
export const MAX_BALLS = 7;
export const POWERUP_FALL_SPEED = 135;
export const POWERUP_DROP_CHANCE = 0.16;

export const POWERUP_DURATION: Record<string, number> = {
  wide: 16,
  laser: 14,
  fire: 11,
  magnet: 14,
};

export const POWERUP_LABEL: Record<string, string> = {
  wide: 'PALETA ANCHA',
  multi: 'MULTIBOLA',
  laser: 'LÁSER',
  fire: 'BOLA DE FUEGO',
  life: 'VIDA EXTRA',
  magnet: 'IMÁN',
};

export const POWERUP_ICON: Record<string, string> = {
  wide: '▬',
  multi: '●●●',
  laser: '↟',
  fire: '🔥',
  life: '♥',
  magnet: '∩',
};

export const BRICK_COLORS = {
  normal: ['#39d5ff', '#7c6cff', '#ff5fd2', '#ffb03a', '#4dffa8', '#ff5b6e'],
  reinforced: '#ffc857',
  strong: '#ff7b54',
  indestructible: '#7c8aa8',
  explosive: '#ff4d6d',
} as const;

export const STORAGE_KEYS = {
  highScore: 'arkastim.highscore.v1',
  unlocked: 'arkastim.unlocked.v1',
  levelScores: 'arkastim.levelScores.v1',
  muted: 'arkastim.muted.v1',
  consent: 'arkastim.consent.v1',
  visitsCache: 'arkastim.visits.cache.v1',
  visitsSession: 'arkastim.visits.session.v1',
  lastLevel: 'arkastim.lastLevel.v1',
} as const;
