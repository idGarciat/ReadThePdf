import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BookCover } from '@/components/book-cover';
import { PressableScale } from '@/components/pressable-scale';
import { ProgressBar } from '@/components/progress-bar';
import { Spacing } from '@/constants/theme';
import { readingProgress } from '@/lib/format';
import { useTheme } from '@/hooks/use-theme';
import type { Book } from '@/types/library';

type ContinueReadingCardProps = {
  book: Book;
  onOpen: (book: Book) => void;
};

/**
 * A band separated by rules rather than a card: it belongs to the page, not to
 * a generic surface.
 */
export function ContinueReadingCard({ book, onOpen }: ContinueReadingCardProps) {
  const theme = useTheme();
  const progress = readingProgress(book);
  const percent = Math.round(progress * 100);

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Continuar leyendo ${book.title}`}
      onPress={() => onOpen(book)}
      scaleTo={0.99}
      style={[styles.band, { borderColor: theme.border }]}>
      <BookCover book={book} compact style={styles.cover} />

      <View style={styles.content}>
        <AppText variant="label" themeColor="accent">
          Seguir leyendo
        </AppText>

        <AppText variant="subtitle" numberOfLines={1} style={styles.title}>
          {book.title}
        </AppText>

        <View style={styles.progressRow}>
          <ProgressBar
            progress={progress}
            color={theme.accent}
            trackColor={theme.border}
            animateOnMount
            height={2}
            style={styles.progressTrack}
          />
          <AppText variant="caption" themeColor="textSecondary" style={styles.percent}>
            {percent}%
          </AppText>
        </View>

        <AppText variant="caption" themeColor="textMuted" numberOfLines={1}>
          Página {book.lastPage}
          {book.pageCount ? ` de ${book.pageCount}` : ''}
        </AppText>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  band: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.lg,
  },
  cover: {
    width: 44,
    height: 63,
  },
  content: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 16,
    lineHeight: 21,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: 2,
  },
  progressTrack: {
    flex: 1,
  },
  percent: {
    minWidth: 32,
    textAlign: 'right',
  },
});
