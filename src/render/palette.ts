import type { Category } from '../game/catalog';

/** Pink belongs to the player: the ball, its pointer and the main button. */
export const COLORS = {
  pink: '#ff6b9d',
  ink: '#14302a',
  paper: '#ffffff',
  marigold: '#ffc531',
  tomato: '#ee4b3a',
  sky: '#bfe3f0',
  blue: '#3f7fd6',
  teal: '#1f8a8a',
  mint: '#a9e2c4',
  carpetLight: '#43a37e',
  carpetDark: '#3d9875',
  wood: '#e0a86b',
  woodDark: '#a8703f',
  steel: '#a9b7b8',
  slate: '#3a4a52',
  cookie: '#d79a55',
  chocolate: '#5a3422',
  leaf: '#2f9e52',
  skin: '#f0b98d',
  skinDark: '#8d5a3b',
  glass: '#c9eef0',
} as const;

/** What flies around when something is swallowed. */
export const CRUMBS: Record<Category, readonly string[]> = {
  tracking: [COLORS.cookie, COLORS.chocolate],
  email: [COLORS.paper, COLORS.blue],
  ads: [COLORS.tomato, COLORS.marigold],
  analytics: [COLORS.blue, COLORS.marigold],
  ai: [COLORS.teal, COLORS.mint],
  data: [COLORS.blue, COLORS.steel],
  people: [COLORS.pink, COLORS.marigold, COLORS.paper],
  office: [COLORS.wood, COLORS.leaf],
};
