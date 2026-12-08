import type { LevelMeta } from './types';

export interface LevelDefinition {
  id: number;
  name: string;
  subtitle: string;
  difficulty: number;
  theme: string;
  rows: string[];
}

/**
 * 12 columnas por fila.
 * .  vacío       1-5  ladrillo normal (color)
 * R  reforzado (2 golpes)   S  resistente (3 golpes)
 * X  indestructible        E  explosivo en cadena
 */
export const LEVELS: LevelDefinition[] = [
  {
    id: 1,
    name: 'Primer Contacto',
    subtitle: 'Rejilla retro',
    difficulty: 1,
    theme: 'retro-grid',
    rows: [
      '............',
      '....1111....',
      '..11111111..',
      '.1111111111.',
      '..11111111..',
      '....1111....',
    ],
  },
  {
    id: 2,
    name: 'Neón Solar',
    subtitle: 'Atardecer synthwave',
    difficulty: 1,
    theme: 'synthwave',
    rows: [
      '....2222....',
      '...222222...',
      '..22222222..',
      '.2222222222.',
      '222222222222',
    ],
  },
  {
    id: 3,
    name: 'Circuito Roto',
    subtitle: 'Trazas digitales',
    difficulty: 2,
    theme: 'circuit',
    rows: [
      '11..11..11..',
      '.11..11..11.',
      '..11..11..11',
      'RR..RR..RR..',
      '..11..11..11',
      '.11..11..11.',
      '11..11..11..',
    ],
  },
  {
    id: 4,
    name: 'Campo de Asteroides',
    subtitle: 'Espacio profundo',
    difficulty: 2,
    theme: 'space',
    rows: [
      '..33....33..',
      '.3333..3333.',
      '..33....33..',
      '...X....X...',
      '..44....44..',
      '.4444..4444.',
      '..44....44..',
    ],
  },
  {
    id: 5,
    name: 'Ondas de Plasma',
    subtitle: 'Interferencia cromática',
    difficulty: 3,
    theme: 'plasma',
    rows: [
      '.5.5.5.5.5.5',
      '5.5.5.5.5.5.',
      '.5.5.5.5.5.5',
      '5.5.5.5.5.5.',
      '.5R5.5R5.5R5',
      '5.5.5.5.5.5.',
    ],
  },
  {
    id: 6,
    name: 'Corazón de Cristal',
    subtitle: 'Aurora boreal',
    difficulty: 3,
    theme: 'aurora',
    rows: [
      '..44....44..',
      '.4444..4444.',
      '.4444444444.',
      '..44RRRR44..',
      '...4RRRR4...',
      '....4444....',
      '.....44.....',
    ],
  },
  {
    id: 7,
    name: 'Panal Eléctrico',
    subtitle: 'Hexágonos de neón',
    difficulty: 4,
    theme: 'hex',
    rows: [
      '11.11.11.11.',
      '.11.11.11.11',
      '11.E1.11.E1.',
      '.11.11.11.11',
      '11.11.11.11.',
      '.11.11.11.11',
    ],
  },
  {
    id: 8,
    name: 'Lluvia Matrix',
    subtitle: 'Código verde',
    difficulty: 4,
    theme: 'matrix',
    rows: [
      '3.3.3.3.3.3.',
      '.3.3.3.3.3.3',
      '3.R.3.R.3.R.',
      '.3.3.3.3.3.3',
      '3.R.3.R.3.R.',
      '.3.3.3.3.3.3',
      '3.3.3.3.3.3.',
    ],
  },
  {
    id: 9,
    name: 'La Fortaleza',
    subtitle: 'Plano técnico',
    difficulty: 5,
    theme: 'blueprint',
    rows: [
      'XX........XX',
      'XX.SSSSSS.XX',
      '...SSSSSS...',
      '...SRRRRS...',
      '...S.EE.S...',
      '...SSSSSS...',
      'XX........XX',
    ],
  },
  {
    id: 10,
    name: 'Núcleo Final',
    subtitle: 'Lava y ceniza',
    difficulty: 5,
    theme: 'lava',
    rows: [
      'XX.EESSEE.XX',
      'X.SSRRRRSS.X',
      '..SS.EE.SS..',
      '.RRRRRRRRRR.',
      '..SS.EE.SS..',
      'X.SSRRRRSS.X',
      'XX.EESSEE.XX',
    ],
  },
];

export const LEVEL_COUNT = LEVELS.length;

export function getLevel(index: number): LevelDefinition {
  const level = LEVELS[index];
  if (!level) throw new Error(`Nivel inexistente: ${index}`);
  return level;
}

export function toLevelMeta(level: LevelDefinition): LevelMeta {
  return {
    id: level.id,
    name: level.name,
    subtitle: level.subtitle,
    difficulty: level.difficulty,
    theme: level.theme,
  };
}
