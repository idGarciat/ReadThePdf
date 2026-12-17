import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BookCover } from '@/components/book-cover';
import { PressableScale } from '@/components/pressable-scale';
import { ProgressBar } from '@/components/progress-bar';
import { Spacing } from '@/constants/theme';
import { bookMeta, readingProgress } from '@/lib/format';
import { useTheme } from '@/hooks/use-theme';
import type { Book } from '@/types/library';

type BookCardProps = {
  book: Book;
  onOpen: (book: Book) => void;
  onMenu: (book: Book) => void;
};

export function BookCard({ book, onOpen, onMenu }: BookCardProps) {
  const theme = useTheme();
  const progress = readingProgress(book);
  const showProgress = progress > 0 && progress < 1;

  return (
    <View style={styles.card}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${book.title}`}
        onPress={() => onOpen(book)}
        onLongPress={() => onMenu(book)}
        delayLongPress={280}
        scaleTo={0.98}
        style={styles.coverTouch}>
        <BookCover book={book} style={styles.cover} />
      </PressableScale>

      <View style={styles.infoRow}>
        <View style={styles.infoText}>
          <AppText variant="bodyStrong" numberOfLines={2} style={styles.title}>
            {book.title}
          </AppText>
          <AppText variant="caption" themeColor="textMuted" numberOfLines={1}>
            {bookMeta(book)}
          </AppText>
          {!book.isSaved && (
            <AppText variant="caption" themeColor="accent" numberOfLines={1}>
              Solo en Recientes
            </AppText>
          )}
          {showProgress && (
            <ProgressBar
              progress={progress}
              color={theme.accent}
              trackColor={theme.border}
              style={styles.progress}
            />
          )}
        </View>

        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`Opciones de ${book.title}`}
          hitSlop={8}
          onPress={() => onMenu(book)}
          scaleTo={0.9}
          style={styles.menuButton}>
          <Ionicons name="ellipsis-horizontal" size={16} color={theme.textMuted} />
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    marginBottom: Spacing.xxl,
  },
  coverTouch: {
    width: '100%',
  },
  cover: {
    width: '100%',
    aspectRatio: 0.7,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.xs,
    paddingTop: Spacing.md,
  },
  infoText: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontSize: 14,
    lineHeight: 19,
  },
  progress: {
    marginTop: 7,
  },
  menuButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -7,
    marginRight: -8,
  },
});
