import { StyleSheet, Text, type TextProps } from 'react-native';

import { FontFamily } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Variant =
  | 'wordmark'
  | 'display'
  | 'title'
  | 'subtitle'
  | 'body'
  | 'bodyStrong'
  | 'caption'
  | 'label'
  | 'numeral';
type TextThemeColor = 'text' | 'textSecondary' | 'textMuted' | 'accent' | 'danger' | 'onAccent';

export type AppTextProps = TextProps & {
  variant?: Variant;
  themeColor?: TextThemeColor;
};

export function AppText({ variant = 'body', themeColor = 'text', style, ...rest }: AppTextProps) {
  const theme = useTheme();

  return <Text style={[styles[variant], { color: theme[themeColor] }, style]} {...rest} />;
}

const styles = StyleSheet.create({
  wordmark: {
    fontFamily: FontFamily.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.4,
  },
  display: {
    fontFamily: FontFamily.display,
    fontSize: 38,
    lineHeight: 43,
    letterSpacing: -1.1,
  },
  title: {
    fontFamily: FontFamily.display,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.6,
  },
  subtitle: {
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 17,
    lineHeight: 23,
    letterSpacing: -0.1,
  },
  body: {
    fontFamily: FontFamily.body,
    fontSize: 15,
    lineHeight: 23,
  },
  bodyStrong: {
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 15,
    lineHeight: 21,
  },
  caption: {
    fontFamily: FontFamily.bodyMedium,
    fontSize: 12.5,
    lineHeight: 17,
    letterSpacing: 0.1,
  },
  label: {
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.2,
  },
  numeral: {
    fontFamily: FontFamily.bodyMedium,
    fontSize: 13,
    lineHeight: 17,
    fontVariant: ['tabular-nums'],
  },
});
