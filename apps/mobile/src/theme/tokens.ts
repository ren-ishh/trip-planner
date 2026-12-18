import type { TextStyle, ViewStyle } from 'react-native';

/**
 * Wayfinder — Quiet Luxury Travel Planner
 * Source of truth: docs/DESIGN.md
 */
export const colors = {
  // Surfaces & canvas
  scrim: 'rgba(22,21,20,0.36)',
  canvas: '#FAF8F5',
  onCanvas: '#161514',
  surface: '#FFFFFF',
  surfaceTranslucent: 'rgba(255, 255, 255, 0.9)',
  onSurface: '#161514',
  onSurfaceMuted: '#6E6A63',
  borderSubtle: '#EBE7DF',
  outline: '#6E6A63',

  // Primary ink actions
  primary: '#161514',
  onPrimary: '#FFFFFF',
  primaryPressed: '#2C2A28',

  // Sparing terracotta accents (pins, stars, active highlights)
  accent: '#D4623F',
  accentText: '#A94425',

  // Confirmed / Offline-ready status
  success: '#2E6F5E',
  successTint: '#EDF5F2',
  onSuccessTint: '#2E6F5E',

  // Tonal layers & timeline tracks
  draftTint: '#F3F0EA',
  onDraftTint: '#6E6A63',
  sand: '#F3EFE8',
  stoneTrack: '#EFECE6',
  timelineLine: '#DDD7CC',

  // Soft amber warnings (unscheduled stops / peak hours)
  alertTint: '#FBF4EB',
  alertBorder: '#EFE0CC',
} as const;

export const fonts = {
  display: 'JakartaBold',
  semibold: 'JakartaSemi',
  body: 'InterRegular',
  medium: 'InterMedium',
} as const;

export const typography = {
  headlineLg: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
    color: colors.onCanvas,
  },
  headlineLgMobile: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.5,
    color: colors.onCanvas,
  },
  headlineMd: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.3,
    color: colors.onSurface,
  },
  titleMd: {
    fontFamily: fonts.semibold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.25,
    color: colors.onSurface,
  },
  bodyLg: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 24,
    letterSpacing: 0,
    color: colors.onSurface,
  },
  bodyMd: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0,
    color: colors.onSurface,
  },
  bodySm: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0,
    color: colors.onSurfaceMuted,
  },
  labelLg: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.1,
    color: colors.onSurface,
  },
  labelMd: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0,
    color: colors.onSurface,
  },
  labelSm: {
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.1,
    color: colors.onSurfaceMuted,
  },
} satisfies Record<string, TextStyle>;

/** Apply to dates, night counts, ratings, distances, and saved durations. */
export const tabularNums: TextStyle = {
  fontVariant: ['tabular-nums'],
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  pageMargin: 20,
  xl: 24,
  section: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 20,
  xl: 24,
  full: 9999,
} as const;

export const touchTarget = {
  min: 48,
  primaryButtonHeight: 52,
} as const;

export const motion = {
  stateChangeMs: 100,
  surfaceEnterMs: 200,
} as const;

/** Editorial hairline surface — depth via 1px Warm Stone border, no drop shadows. */
export const hairlineCard: ViewStyle = {
  backgroundColor: colors.surface,
  borderWidth: 1,
  borderColor: colors.borderSubtle,
  borderRadius: radius.lg,
};
