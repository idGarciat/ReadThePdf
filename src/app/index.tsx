import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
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
import { BookCover } from '@/components/book-cover';
import { EmptyLibrary } from '@/components/empty-library';
import { PressableScale } from '@/components/pressable-scale';
import { ProgressBar } from '@/components/progress-bar';
import { FontFamily, Radius, ScreenPadding, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  checkForAppUpdate,
  dismissAppUpdate,
  getCurrentVersion,
  type AppUpdateInfo,
} from '@/lib/app-update';
import { bookMeta, formatBytes, pluralize, readingProgress } from '@/lib/format';
import { bookFileExists } from '@/lib/library-files';
import { useLibrary } from '@/lib/library-store';
import type { Book } from '@/types/library';

const MAX_CONTENT_WIDTH = 640;
const SORT_STORAGE_KEY = 'readthepdf.library.sort.v1';

type LibraryTab = 'recent' | 'saved';
type SortMode = 'recentOpened' | 'recentAdded' | 'name' | 'size';

const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: 'recentOpened', label: 'Abiertos' },
  { value: 'recentAdded', label: 'Agregados' },
  { value: 'name', label: 'Nombre' },
  { value: 'size', label: 'Tamaño' },
];

function sortBooks(items: Book[], mode: SortMode): Book[] {
  const sorted = [...items];

  switch (mode) {
    case 'recentOpened':
      sorted.sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0) || b.addedAt - a.addedAt);
      break;
    case 'recentAdded':
      sorted.sort((a, b) => b.addedAt - a.addedAt);
      break;
    case 'name':
      sorted.sort((a, b) => a.title.localeCompare(b.title, 'es', { sensitivity: 'base' }));
      break;
    case 'size':
      sorted.sort((a, b) => b.size - a.size || b.addedAt - a.addedAt);
      break;
  }

  return sorted;
}

export default function LibraryScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const {
    books,
    ready,
    importing,
    totalSize,
    importBooks,
    saveBook,
    removeBook,
    renameBook,
    getFileUri,
  } = useLibrary();

  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<LibraryTab>('saved');
  const [sortMode, setSortMode] = useState<SortMode>('recentAdded');
  const [sortReady, setSortReady] = useState(false);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [availableUpdate, setAvailableUpdate] = useState<AppUpdateInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const unsavedCount = useMemo(() => books.filter((book) => !book.isSaved).length, [books]);
  const previousUnsavedCount = useRef<number | null>(null);
  const appVersion = useMemo(() => getCurrentVersion(), []);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(SORT_STORAGE_KEY)
      .then((stored) => {
        if (!active || !stored) return;
        if (SORT_OPTIONS.some((option) => option.value === stored)) {
          setSortMode(stored as SortMode);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setSortReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!sortReady) return;
    AsyncStorage.setItem(SORT_STORAGE_KEY, sortMode).catch(() => undefined);
  }, [sortMode, sortReady]);

  useEffect(() => {
    if (!ready) return;

    let active = true;
    void checkForAppUpdate()
      .then((update) => {
        if (active) setAvailableUpdate(update);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [ready]);

  // Opening a PDF from another app should surface it in Recientes as soon as the
  // user comes back, without stealing the tab the user chose manually.
  useEffect(() => {
    if (!ready) {
      return;
    }

    const previous = previousUnsavedCount.current;
    previousUnsavedCount.current = unsavedCount;

    // On the first hydration (previous === null) show Recientes when there are
    // documents waiting to be saved; later, only switch when a new one appears.
    if (unsavedCount > (previous ?? 0)) {
      setActiveTab('recent');
    }
  }, [ready, unsavedCount]);

  const recentBooks = useMemo(
    () => books.filter((book) => book.lastOpenedAt !== null),
    [books]
  );

  const savedBooks = useMemo(() => books.filter((book) => book.isSaved), [books]);

  const continueBook = useMemo(
    () =>
      recentBooks
        .filter((book) => bookFileExists(book))
        .sort((first, second) => (second.lastOpenedAt ?? 0) - (first.lastOpenedAt ?? 0))[0] ?? null,
    [recentBooks]
  );

  const activeBooks = activeTab === 'recent' ? recentBooks : savedBooks;
  const sortedBooks = useMemo(() => sortBooks(activeBooks, sortMode), [activeBooks, sortMode]);
  const filteredBooks = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();

    if (!normalizedQuery) {
      return sortedBooks;
    }

    return sortedBooks.filter((book) => book.title.toLocaleLowerCase().includes(normalizedQuery));
  }, [sortedBooks, query]);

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

  const handleShare = async (book: Book) => {
    if (!bookFileExists(book)) {
      Alert.alert('Archivo no encontrado', 'La copia local de este PDF ya no está disponible.');
      return;
    }

    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert('No se puede compartir', 'Compartir no está disponible en este dispositivo.');
        return;
      }

      await Sharing.shareAsync(getFileUri(book), {
        mimeType: 'application/pdf',
        dialogTitle: book.title,
        UTI: 'com.adobe.pdf',
      });
    } catch (error) {
      Alert.alert(
        'No se pudo compartir',
        error instanceof Error ? error.message : 'Inténtalo otra vez.'
      );
    }
  };

  const openUpdate = async (update: AppUpdateInfo) => {
    const target = update.apkUrl ?? update.releaseUrl;
    try {
      await Linking.openURL(target);
    } catch {
      Alert.alert('No se pudo abrir la actualización', 'Inténtalo de nuevo más tarde.');
    }
  };

  const handleManualUpdateCheck = async () => {
    if (checkingUpdate) return;

    setCheckingUpdate(true);
    try {
      const update = await checkForAppUpdate({ force: true });
      if (!update) {
        Alert.alert('Sin actualizaciones', 'Ya tienes la versión más reciente de ReadThePDF.');
        return;
      }

      setAvailableUpdate(update);
      Alert.alert(
        'Actualización disponible',
        `Hay una nueva versión (${update.latestVersion}). Tu biblioteca y progreso se conservan al instalarla.`,
        [
          { text: 'Más tarde', style: 'cancel' },
          { text: 'Actualizar', onPress: () => void openUpdate(update) },
        ]
      );
    } catch {
      Alert.alert('No se pudo comprobar', 'Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const showAbout = () => {
    Alert.alert(
      'ReadThePDF',
      `Un lector de PDF sin distracciones. Tus documentos se guardan únicamente en tu dispositivo y no se suben a ningún servidor.\n\nVersión ${appVersion}`,
      [
        { text: 'Cerrar', style: 'cancel' },
        {
          text: checkingUpdate ? 'Buscando…' : 'Buscar actualización',
          onPress: () => void handleManualUpdateCheck(),
        },
      ]
    );
  };

  const renderEmpty = () => {
    if (!ready) {
      return null;
    }

    if (books.length === 0) {
      return <EmptyLibrary onImport={handleImport} importing={importing} />;
    }

    const emptyRecent = activeTab === 'recent' && recentBooks.length === 0;
    const emptySaved = activeTab === 'saved' && savedBooks.length === 0;

    if (!query.trim() && (emptyRecent || emptySaved)) {
      return (
        <View style={styles.noResults}>
          <Ionicons
            name={emptyRecent ? 'time-outline' : 'bookmark-outline'}
            size={22}
            color={theme.textMuted}
          />
          <AppText variant="subtitle">
            {emptyRecent ? 'Todavía no hay documentos recientes' : 'Todavía no has guardado PDFs'}
          </AppText>
          <AppText variant="body" themeColor="textSecondary" style={styles.noResultsText}>
            {emptyRecent
              ? 'Los PDFs que abras aparecerán aquí.'
              : 'Los documentos guardados aparecerán aquí.'}
          </AppText>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={emptyRecent ? 'Ver guardados' : 'Ver recientes'}
            onPress={() => setActiveTab(emptyRecent ? 'saved' : 'recent')}
            scaleTo={0.98}
            style={styles.clearButton}>
            <AppText variant="bodyStrong" themeColor="accent">
              {emptyRecent ? 'Ver guardados' : 'Ver recientes'}
            </AppText>
          </PressableScale>
        </View>
      );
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

      {availableUpdate && !query.trim() && (
        <View style={[styles.updateBanner, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.updateBannerBody}>
            <AppText variant="label" themeColor="accent">
              Actualización disponible
            </AppText>
            <AppText variant="subtitle" style={styles.updateBannerTitle}>
              ReadThePDF v{availableUpdate.latestVersion}
            </AppText>
            <AppText variant="caption" themeColor="textSecondary">
              Instala la nueva versión desde GitHub. Tu biblioteca y progreso se conservan.
            </AppText>
          </View>
          <View style={styles.updateBannerActions}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Actualizar ReadThePDF"
              onPress={() => void openUpdate(availableUpdate)}
              scaleTo={0.98}
              style={[styles.updatePrimary, { backgroundColor: theme.accent }]}>
              <AppText variant="bodyStrong" themeColor="onAccent">Actualizar</AppText>
            </PressableScale>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Recordar más tarde"
              hitSlop={8}
              onPress={() => {
                void dismissAppUpdate(availableUpdate.latestVersion);
                setAvailableUpdate(null);
              }}
              style={({ pressed }) => [styles.updateSecondary, pressed && styles.pressed]}>
              <AppText variant="caption" themeColor="textSecondary">Más tarde</AppText>
            </Pressable>
          </View>
        </View>
      )}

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

      {books.length > 0 && (
        <>
          <View style={[styles.tabs, { borderBottomColor: theme.border }]}>
            <LibraryTabButton
              label="Recientes"
              count={recentBooks.length}
              selected={activeTab === 'recent'}
              onPress={() => {
                setActiveTab('recent');
                void Haptics.selectionAsync();
              }}
            />
            <LibraryTabButton
              label="Guardados"
              count={savedBooks.length}
              selected={activeTab === 'saved'}
              onPress={() => {
                setActiveTab('saved');
                void Haptics.selectionAsync();
              }}
            />
          </View>

          {activeTab === 'recent' && continueBook && !query.trim() && (
            <ContinueReadingCard book={continueBook} onOpen={openBook} />
          )}

          <View style={styles.sectionRow}>
            <AppText variant="label" themeColor="textSecondary">
              {query.trim() ? 'Resultados' : activeTab === 'recent' ? 'Recientes' : 'Guardados'}
            </AppText>
            <AppText variant="caption" themeColor="textMuted">
              {filteredBooks.length}
            </AppText>
          </View>

          {!query.trim() && activeBooks.length > 1 && (
            <View style={styles.sortRow}>
              <AppText variant="caption" themeColor="textMuted">
                Ordenar por
              </AppText>
              <View style={styles.sortChips}>
                {SORT_OPTIONS.map((option) => {
                  const selected = option.value === sortMode;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="button"
                      accessibilityLabel={`Ordenar por ${option.label}`}
                      accessibilityState={{ selected }}
                      onPress={() => {
                        setSortMode(option.value);
                        void Haptics.selectionAsync();
                      }}
                      style={[
                        styles.sortChip,
                        {
                          borderColor: selected ? theme.accent : theme.border,
                          backgroundColor: selected ? theme.accentSoft : 'transparent',
                        },
                      ]}>
                      <AppText
                        variant="caption"
                        themeColor={selected ? 'accent' : 'textSecondary'}
                        style={styles.sortChipText}>
                        {option.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </>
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
        onSave={(book) => {
          void saveBook(book.id)
            .then(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success))
            .catch((error: unknown) => {
              Alert.alert(
                'No se pudo guardar',
                error instanceof Error ? error.message : 'Inténtalo otra vez.'
              );
            });
        }}
        onShare={(book) => {
          void handleShare(book);
        }}
        onDelete={(book) => {
          removeBook(book.id);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        }}
      />
    </View>
  );
}

function ContinueReadingCard({
  book,
  onOpen,
}: {
  book: Book;
  onOpen: (book: Book) => void;
}) {
  const theme = useTheme();
  const progress = readingProgress(book);
  const pageLabel = book.pageCount
    ? `Página ${book.lastPage} de ${book.pageCount}`
    : `Página ${book.lastPage}`;

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Continuar leyendo ${book.title}`}
      onPress={() => onOpen(book)}
      scaleTo={0.985}
      style={[styles.continueCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <BookCover book={book} compact style={styles.continueCover} />
      <View style={styles.continueBody}>
        <AppText variant="label" themeColor="accent">
          Continuar leyendo
        </AppText>
        <AppText variant="title" numberOfLines={2} style={styles.continueTitle}>
          {book.title}
        </AppText>
        <AppText variant="caption" themeColor="textSecondary" numberOfLines={1}>
          {pageLabel} · {bookMeta(book)}
        </AppText>
        {progress > 0 && progress < 1 && (
          <ProgressBar
            progress={progress}
            color={theme.accent}
            trackColor={theme.border}
            style={styles.continueProgress}
          />
        )}
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
    </PressableScale>
  );
}

function LibraryTabButton({
  label,
  count,
  selected,
  onPress,
}: {
  label: string;
  count: number;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();

  return (
    <PressableScale
      accessibilityRole="tab"
      accessibilityLabel={`${label}, ${count}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      scaleTo={0.99}
      style={styles.tabButton}>
      <View style={styles.tabLabelRow}>
        <AppText variant="bodyStrong" themeColor={selected ? 'accent' : 'textSecondary'}>
          {label}
        </AppText>
        <AppText variant="numeral" themeColor={selected ? 'accent' : 'textMuted'}>
          {count}
        </AppText>
      </View>
      <View
        style={[
          styles.tabIndicator,
          { backgroundColor: selected ? theme.accent : 'transparent' },
        ]}
      />
    </PressableScale>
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
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginTop: Spacing.xl,
  },
  tabButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
  tabLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  tabIndicator: {
    position: 'absolute',
    right: Spacing.xl,
    bottom: 0,
    left: Spacing.xl,
    height: 2,
    borderRadius: 2,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.xl,
    marginBottom: Spacing.md,
  },
  continueCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: Spacing.lg,
  },
  continueCover: {
    width: 64,
    aspectRatio: 0.72,
  },
  continueBody: {
    flex: 1,
    gap: 3,
  },
  continueTitle: {
    fontSize: 18,
    lineHeight: 23,
  },
  continueProgress: {
    marginTop: 6,
    maxWidth: 180,
  },
  updateBanner: {
    marginTop: Spacing.xl,
    padding: Spacing.lg,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: Spacing.md,
  },
  updateBannerBody: {
    gap: 4,
  },
  updateBannerTitle: {
    fontSize: 18,
    lineHeight: 23,
  },
  updateBannerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  updatePrimary: {
    minHeight: 40,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  updateSecondary: {
    minHeight: 40,
    paddingHorizontal: Spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sortRow: {
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  sortChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  sortChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  sortChipText: {
    fontSize: 12,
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
