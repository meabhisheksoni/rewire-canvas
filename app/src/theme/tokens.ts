/**
 * Rewire Canvas Design System Tokens
 * Derived from docs/research/02-cartoon-canvas-ux.md (Section 2).
 * Zero React Native runtime imports so tokens can be shared across UI and pure logic tests.
 */

export type ThemeMode = 'daylight' | 'twilight';

export const DAYLIGHT_TOKENS = {
  canvas: {
    paper: '#F9F4EA',
    card: '#FFFDF8',
    parchment: '#EFE6D5',
  },
  ink: {
    charcoal: '#2B2836',
    graphite: '#645F70',
  },
  pigment: {
    emerald: '#2E8B6E',
    gold: '#E8A838',
    terracotta: '#D16B54',
    indigo: '#3D5275',
    sage: '#84A98C',
    lavender: '#9B8EC4',
  },
} as const;

export const TWILIGHT_TOKENS = {
  night: {
    paper: '#1C1B24',
    card: '#262432',
    parchment: '#302D3E',
    ink: '#F2ECE1',
    graphite: '#B5AFC2',
    emerald: '#4FB894',
    gold: '#F0B854',
    terracotta: '#E08670',
    shield: '#5E81AC',
    sage: '#93B89B',
    lavender: '#B1A4D9',
  },
} as const;

export interface CanvasThemePalette {
  mode: ThemeMode;
  paper: string;
  card: string;
  parchment: string;
  inkPrimary: string;
  inkSecondary: string;
  emerald: string;
  gold: string;
  terracotta: string;
  shieldIndigo: string;
  sage: string;
  lavender: string;
}

export const DAYLIGHT_PALETTE: CanvasThemePalette = {
  mode: 'daylight',
  paper: DAYLIGHT_TOKENS.canvas.paper,
  card: DAYLIGHT_TOKENS.canvas.card,
  parchment: DAYLIGHT_TOKENS.canvas.parchment,
  inkPrimary: DAYLIGHT_TOKENS.ink.charcoal,
  inkSecondary: DAYLIGHT_TOKENS.ink.graphite,
  emerald: DAYLIGHT_TOKENS.pigment.emerald,
  gold: DAYLIGHT_TOKENS.pigment.gold,
  terracotta: DAYLIGHT_TOKENS.pigment.terracotta,
  shieldIndigo: DAYLIGHT_TOKENS.pigment.indigo,
  sage: DAYLIGHT_TOKENS.pigment.sage,
  lavender: DAYLIGHT_TOKENS.pigment.lavender,
};

export const TWILIGHT_PALETTE: CanvasThemePalette = {
  mode: 'twilight',
  paper: TWILIGHT_TOKENS.night.paper,
  card: TWILIGHT_TOKENS.night.card,
  parchment: TWILIGHT_TOKENS.night.parchment,
  inkPrimary: TWILIGHT_TOKENS.night.ink,
  inkSecondary: TWILIGHT_TOKENS.night.graphite,
  emerald: TWILIGHT_TOKENS.night.emerald,
  gold: TWILIGHT_TOKENS.night.gold,
  terracotta: TWILIGHT_TOKENS.night.terracotta,
  shieldIndigo: TWILIGHT_TOKENS.night.shield,
  sage: TWILIGHT_TOKENS.night.sage,
  lavender: TWILIGHT_TOKENS.night.lavender,
};

export function getThemePalette(mode: ThemeMode): CanvasThemePalette {
  return mode === 'twilight' ? TWILIGHT_PALETTE : DAYLIGHT_PALETTE;
}

export const TYPOGRAPHY_TOKENS = {
  displayFamily: 'FrauncesSoft-SemiBold',
  displayFallback: 'Georgia',
  uiFamily: 'PlusJakartaSans-SemiBold',
  uiFallback: 'System',
  editorialFamily: 'Lora-Regular',
  editorialFallback: 'Georgia',
  tabularFontVariant: ['tabular-nums'] as const,
} as const;

export const MOTION_TOKENS = {
  paperSpring: {
    damping: 16,
    stiffness: 180,
    mass: 0.9,
  },
  stampTimingMs: {
    pressCompress: 70,
    tickDraw: 220,
    crossStroke1: 180,
    crossStroke2: 200,
  },
  spacing: {
    cellMinWidth: 44,
    cellMinHeight: 56,
    cardRadius: 16,
    tileRadius: 12,
  },
} as const;
