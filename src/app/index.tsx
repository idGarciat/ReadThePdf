import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { BookActionsSheet } from '@/components/book-actions-sheet';
import { BookCard } from '@/components/book-card';
import { ContinueReadingCard } from '@/components/continue-reading-card';
import { EmptyLibrary } from '@/components/empty-library';
import { PressableScale } from '@/components/pressable-scale';
import { FontFamily, Radius, ScreenPadding, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatBytes, pluralize } from '@/lib/format';
import { bookFileExists } from '@/lib/library-files';
import { useLibrary } from '@/lib/library-store';
import type { Book } from '@/types/library';

const MAX_CONTENT_WIDTH = 640;

export default function LibraryScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { books, ready, importing, totalSize, importBooks, removeBook, renameBook } = useLibrary();

  const [query, setQuery] = useState('');
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);

  const sortedBooks = useMemo(
    () =>
      [...books].sort(
        (first, second) =>
          (second.lastOpenedAt ?? second.addedAt) - (first.lastOpenedAt ?? first.addedAt)
      ),
    [books]
  );

  const filteredBooks = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();

    if (!normalizedQuery) {
      return sortedBooks;
    }

    return sortedBooks.filter((book) => book.title.toLocaleLowerCase().includes(normalizedQuery));
  }, [query, sortedBooks]);

  const continueBook = useMemo(
    () => sortedBooks.find((book) => book.lastOpenedAt !== null && book.lastPage > 1),
    [sortedBooks]
  );

  const contentWidth = Math.min(width, MAX_CONTENT_WIDTH);
  const cardWidth = (contentWidth - ScreenPadding * 2 - Spacing.lg) / 2;

  const openBook = (book: Book) => {
    if (!bookFileExists(book)) {
      Alert.alert(
        'Archivo no encontrado',
        'La copia local de este PDF ya no está disponible. Puedes quitarlo de tu biblioteca.',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Quitar', style: 'destructive', onPress: () => removeBook(book.id) },
        ]
      );
      return;
    }

    void Haptics.selectionAsync();
    router.push({ pathname: '/reader', params: { id: book.id } });
  };

  const handleImport = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const outcome = await importBooks();

      if (outcome.imported > 0) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }

      if (outcome.skipped > 0) {
        Alert.alert(
          'Algunos archivos no se añadieron',
          `${outcome.skipped} ${pluralize(
            outcome.skipped,
            'archivo ya estaba en tu biblioteca o no se pudo leer',
            'archivos ya estaban en tu biblioteca o no se pudieron leer'
          )}.`
        );
      }
    } catch (error) {
      Alert.alert(
        'No se pudo importar',
        error instanceof Error ? error.message : 'Inténtalo de nuevo.'
      );
    }
  };

  const showAbout = () => {
    Alert.alert(
      'ReadThePDF',
      'Un lector de PDF sin distracciones. Tus documentos se guardan únicamente en tu dispositivo y no se suben a ningún servidor.\n\nVersión 1.0.0',
      [{ text: 'Entendido' }]
    );
  };

  const renderEmpty = () => {
    if (!ready) {
      return null;
    }

    if (books.length === 0) {
      return <EmptyLibrary onImport={handleImport} importing={importing} />;
    }

    return (
      <View style={styles.noResults}>
        <AppText variant="title">Sin resultados</AppText>
        <AppText variant="body" themeColor="textSecondary" style={styles.noResultsText}>
          No hay documentos que coincidan con «{query.trim()}».
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Limpiar búsqueda"
          onPress={() => setQuery('')}
          hitSlop={8}
          style={({ pressed }) => [styles.clearButton, pressed && styles.pressed]}>
          <AppText variant="bodyStrong" themeColor="accent">
            Limpiar búsqueda
          </AppText>
        </Pressable>
      </View>
    );
  };

  if (!ready) {
    return (
      <View style={[styles.loadingScreen, { backgroundColor: theme.background }]}>
        <AppText variant="wordmark" themeColor="textSecondary">
          ReadThePDF
        </AppText>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }

  const header = (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        <AppText variant="wordmark">ReadThePDF</AppText>
        <View style={styles.spacer} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Acerca de ReadThePDF"
          hitSlop={10}
          onPress={showAbout}
          style={({ pressed }) => [pressed && styles.pressed]}>
          <AppText variant="caption" themeColor="textSecondary">
            Acerca de
          </AppText>
        </Pressable>
      </View>

      <AppText variant="display">Tu biblioteca</AppText>
      <AppText variant="body" themeColor="textSecondary" style={styles.subheading}>
        {books.length === 0
          ? 'Tus PDFs, en un solo lugar y sin conexión.'
          : `${books.length} ${pluralize(
              books.length,
              'documento',
              'documentos'
            )}, ${formatBytes(totalSize)}`}
      </AppText>

      {books.length > 0 && (
        <View style={[styles.searchRow, { borderBottomColor: theme.borderStrong }]}>
          <Ionicons name="search-outline" size={17} color={theme.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar por título"
            placeholderTextColor={theme.textMuted}
            returnKeyType="search"
            autoCorrect={false}
            underlineColorAndroid="transparent"
            style={[styles.searchInput, { color: theme.text, fontFamily: FontFamily.body }]}
          />
          {query.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Limpiar búsqueda"
              hitSlop={8}
              onPress={() => setQuery('')}
              style={({ pressed }) => [styles.searchClear, pressed && styles.pressed]}>
              <Ionicons name="close" size={16} color={theme.textMuted} />
            </Pressable>
          )}
        </View>
      )}

      {continueBook && !query.trim() && (
        <View style={styles.continueWrap}>
          <ContinueReadingCard book={continueBook} onOpen={openBook} />
        </View>
      )}

      {books.length > 0 && (
        <View style={styles.sectionRow}>
          <AppText variant="label" themeColor="textSecondary">
            {query.trim() ? 'Resultados' : 'Documentos'}
          </AppText>
          <AppText variant="caption" themeColor="textMuted">
            {query.trim() ? filteredBooks.length : books.length}
          </AppText>
        </View>
      )}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <FlatList
          data={filteredBooks}
          keyExtractor={(item) => item.id}
          numColumns={2}
          renderItem={({ item }) => (
            <View style={{ width: cardWidth }}>
              <BookCard book={item} onOpen={openBook} onMenu={setSelectedBook} />
            </View>
          )}
          columnWrapperStyle={styles.columns}
          ListHeaderComponent={header}
          ListEmptyComponent={renderEmpty}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.listContent,
            { maxWidth: MAX_CONTENT_WIDTH, paddingBottom: insets.bottom + 108 },
          ]}
        />
      </SafeAreaView>

      {books.length > 0 && (
        <View
          style={[
            styles.importBar,
            {
              backgroundColor: theme.background,
              borderTopColor: theme.border,
              paddingBottom: insets.bottom + Spacing.md,
            },
          ]}>
          <View style={styles.importBarInner}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Añadir PDF"
              disabled={importing}
              onPress={handleImport}
              scaleTo={0.98}
              style={[styles.importButton, { backgroundColor: theme.accent }]}>
              {importing ? (
                <ActivityIndicator size="small" color={theme.onAccent} />
              ) : (
                <Ionicons name="add" size={20} color={theme.onAccent} />
              )}
              <AppText variant="bodyStrong" themeColor="onAccent">
                {importing ? 'Importando…' : 'Añadir PDF'}
              </AppText>
            </PressableScale>
          </View>
        </View>
      )}

      <BookActionsSheet
        book={selectedBook}
        onClose={() => setSelectedBook(null)}
        onRename={(id, title) => {
          renameBook(id, title);
          void Haptics.selectionAsync();
        }}
        onDelete={(book) => {
          removeBook(book.id);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.lg,
  },
  listContent: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: ScreenPadding,
    paddingTop: Spacing.md,
    flexGrow: 1,
  },
  header: {
    paddingBottom: Spacing.sm,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  spacer: {
    flex: 1,
  },
  subheading: {
    marginTop: Spacing.xs,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    height: 44,
    borderBottomWidth: 1,
    marginTop: Spacing.xl,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    height: '100%',
    paddingVertical: 0,
  },
  searchClear: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueWrap: {
    marginTop: Spacing.xl,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.xl,
    marginBottom: Spacing.md,
  },
  columns: {
    gap: Spacing.lg,
  },
  noResults: {
    alignItems: 'center',
    paddingTop: Spacing.xxxl,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  noResultsText: {
    textAlign: 'center',
    maxWidth: 280,
  },
  clearButton: {
    paddingVertical: Spacing.sm,
    marginTop: Spacing.xs,
  },
  pressed: {
    opacity: 0.6,
  },
  importBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: ScreenPadding,
    paddingTop: Spacing.md,
  },
  importBarInner: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
  },
  importButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    height: 50,
    borderRadius: Radius.sm,
  },
});
