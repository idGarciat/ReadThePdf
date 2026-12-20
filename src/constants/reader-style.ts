import { ReaderColors } from '@/constants/theme';

export { FontFamily, Radius, Spacing } from '@/constants/theme';

export type ReaderSurface = {
  background: string;
  surface: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  borderStrong: string;
  accent: string;
  accentSoft: string;
};

/** The reader stays dark regardless of the system theme; its modals follow it. */
export function useReaderSurface(): ReaderSurface {
  return {
    background: ReaderColors.background,
    surface: ReaderColors.surface,
    text: ReaderColors.text,
    textSecondary: ReaderColors.textSecondary,
    textMuted: ReaderColors.textMuted,
    border: ReaderColors.border,
    borderStrong: ReaderColors.borderStrong,
    accent: ReaderColors.accent,
    accentSoft: 'rgba(154, 199, 178, 0.13)',
  };
}
