import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
import { CoverPalettes, FontFamily } from '@/constants/theme';
import { hashString } from '@/lib/format';
import type { Book } from '@/types/library';

type BookCoverProps = {
  book: Pick<Book, 'fileName' | 'title' | 'pageCount'>;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * A flat, typographic cover. No gradients, gloss or decorative circles: the
 * whole library grid of inks is the visual signature.
 */
export function BookCover({ book, compact = false, style }: BookCoverProps) {
  const hash = hashString(book.fileName);
  const palette = CoverPalettes[hash % CoverPalettes.length];
  const catalogCode = `RTP / ${String((hash % 999) + 1).padStart(3, '0')}`;
  const pages = book.pageCount && book.pageCount > 0 ? `${book.pageCount} páginas` : 'PDF';

  return (
    <View style={[styles.cover, { backgroundColor: palette.background }, style]}>
      <View style={[styles.frame, compact && styles.frameCompact]} />

      <View style={[styles.inner, compact && styles.innerCompact]}>
        {!compact && (
          <AppText style={[styles.catalogCode, { color: palette.foreground }]}>
            {catalogCode}
          </AppText>
        )}
        <AppText
          numberOfLines={compact ? 2 : 4}
          style={[
            styles.title,
            compact && styles.titleCompact,
            { color: palette.foreground },
          ]}>
          {book.title}
        </AppText>

        {!compact && (
          <View style={styles.footer}>
            <View style={[styles.rule, { backgroundColor: palette.rule }]} />
            <AppText
              numberOfLines={1}
              style={[styles.footerText, { color: palette.foreground }]}>
              {pages}
            </AppText>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    borderRadius: 3,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  frame: {
    position: 'absolute',
    top: 7,
    right: 7,
    bottom: 7,
    left: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 1,
  },
  frameCompact: {
    top: 3,
    right: 3,
    bottom: 3,
    left: 3,
  },
  inner: {
    flex: 1,
    justifyContent: 'space-between',
    paddingTop: 16,
    paddingRight: 14,
    paddingBottom: 14,
    paddingLeft: 14,
  },
  innerCompact: {
    paddingTop: 8,
    paddingRight: 7,
    paddingBottom: 7,
    paddingLeft: 7,
  },
  catalogCode: {
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 8,
    lineHeight: 11,
    letterSpacing: 0.8,
  },
  title: {
    fontFamily: FontFamily.display,
    fontSize: 20,
    lineHeight: 23,
    letterSpacing: -0.35,
  },
  titleCompact: {
    fontSize: 9.5,
    lineHeight: 12,
    letterSpacing: -0.1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rule: {
    width: 18,
    height: 1,
  },
  footerText: {
    flexShrink: 1,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 9.5,
    lineHeight: 12,
    letterSpacing: 0.2,
  },
});
