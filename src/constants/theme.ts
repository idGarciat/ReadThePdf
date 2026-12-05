export type ThemeColors = {
  background: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  borderStrong: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  danger: string;
  overlay: string;
};

/**
 * Cool paper, ink and a single green accent. Deliberately not the warm cream +
 * terracotta pairing that reads as a stock "editorial" template.
 */
const lightColors: ThemeColors = {
  background: '#F4F4F0',
  surface: '#FBFBF8',
  surfaceMuted: '#EAEAE3',
  text: '#171A17',
  textSecondary: '#565B55',
  textMuted: '#6B7068',
  border: '#DCDDD5',
  borderStrong: '#C2C4BA',
  accent: '#2D5A4B',
  accentSoft: '#E0EAE4',
  onAccent: '#F6FAF7',
  danger: '#A6402F',
  overlay: 'rgba(12, 15, 13, 0.56)',
};

const darkColors: ThemeColors = {
  background: '#0F1110',
  surface: '#171A18',
  surfaceMuted: '#202420',
  text: '#F0F0E9',
  textSecondary: '#A9AEA5',
  textMuted: '#848980',
  border: '#2B2F2B',
  borderStrong: '#3A3F39',
  accent: '#9AC7B2',
  accentSoft: '#1C2A24',
  onAccent: '#0C1813',
  danger: '#E58D7D',
  overlay: 'rgba(0, 0, 0, 0.66)',
};

export const Colors = {
  light: lightColors,
  dark: darkColors,
};

/** The reader always uses its own dark surface, independent of the OS theme. */
export const ReaderColors = {
  background: '#0E100F',
  surface: '#171A18',
  text: '#F0F0E9',
  textSecondary: '#A9AEA5',
  textMuted: '#848980',
  border: 'rgba(240, 240, 233, 0.10)',
  borderStrong: 'rgba(240, 240, 233, 0.18)',
  accent: '#9AC7B2',
  danger: '#E58D7D',
};

export type ThemeColor = keyof ThemeColors;
export type ColorSchemeName = keyof typeof Colors;

/**
 * Custom fonts are loaded in `_layout.tsx`. Reference the exact face instead of
 * mixing `fontWeight` with a custom family, which makes Android synthesise weights.
 */
export const FontFamily = {
  display: 'Fraunces_600SemiBold',
  body: 'InstrumentSans_400Regular',
  bodyMedium: 'InstrumentSans_500Medium',
  bodySemiBold: 'InstrumentSans_600SemiBold',
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
};

export const Radius = {
  xs: 4,
  sm: 6,
  md: 10,
  lg: 14,
  pill: 999,
};

export const ScreenPadding = 24;

/**
 * Flat, desaturated cover inks. The palette is the loudest element in the app;
 * everything around it stays quiet.
 */
export const CoverPalettes: {
  background: string;
  foreground: string;
  rule: string;
}[] = [
  { background: '#2B3A4A', foreground: '#F1ECE1', rule: '#A3B4C2' },
  { background: '#5A2D2D', foreground: '#F4E9DE', rule: '#C99E8D' },
  { background: '#2C4A3C', foreground: '#EEF0E6', rule: '#9DB8A7' },
  { background: '#6E5526', foreground: '#F5EEDD', rule: '#D5BE8D' },
  { background: '#46354F', foreground: '#F1E9F0', rule: '#BBA5C4' },
  { background: '#34383A', foreground: '#EFEEE7', rule: '#ABB0AE' },
];
