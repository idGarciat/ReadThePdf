import { useColorScheme } from 'react-native';

import { Colors, type ColorSchemeName, type ThemeColors } from '@/constants/theme';

export function useTheme(): ThemeColors & { scheme: ColorSchemeName; isDark: boolean } {
  const scheme: ColorSchemeName = useColorScheme() === 'dark' ? 'dark' : 'light';
  const colors = Colors[scheme];

  return { ...colors, scheme, isDark: scheme === 'dark' };
}
