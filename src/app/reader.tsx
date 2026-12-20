import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {
  PdfView,
  type PdfHighlight,
  type PdfLoadProgress,
  type PdfViewRef,
  type SearchResult,
} from 'react-native-pdf-jsi';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { PressableScale } from '@/components/pressable-scale';
import { ReaderSearch } from '@/components/reader-search';
import { ReaderTabsTray } from '@/components/reader-tabs-tray';
import { Duration, Ease } from '@/constants/motion';
import { FontFamily, Radius, ReaderColors, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { bookFileExists, fileForBook } from '@/lib/library-files';
import { useLibrary } from '@/lib/library-store';
import {
  hasEmbeddedText,
  searchDocumentText,
  toHighlights,
} from '@/lib/pdf-text-search';
import type { Book, Bookmark } from '@/types/library';

const READER_BACKGROUND = ReaderColors.background;
const DIM_STORAGE_KEY = 'readthepdf.reader.dim';
const DIM_LEVELS = [0, 0.35, 0.6] as const;

// PDFs with a real text layer are vector-based and stay sharp at any zoom.
// Scanned PDFs are raster images (typically 300 DPI): the viewer fits a page to
// the screen width at ~127 DPI, so ~2.5x is already their native resolution.
// Asking for more makes PDFium render oversized tiles, which either get
// upscaled from the scan or fail and leave a stretched base bitmap in place.
const MAX_SCALE_TEXT_PDF = 8;
const MAX_SCALE_SCANNED_PDF = 2.5;

type IoniconName = ComponentProps<typeof Ionicons>['name'];

function goBackToLibrary() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/');
  }
}

function ReaderMessage({
  icon,
  title,
  message,
  primaryAction,
  secondaryAction,
}: {
  icon: IoniconName;
  title: string;
  message: string;
  primaryAction?: { label: string; onPress: () => void };
  secondaryAction?: { label: string; onPress: () => void };
}) {
  const theme = useTheme();

  return (
    <View style={[styles.messageScreen, { backgroundColor: READER_BACKGROUND }]}>
      <View style={[styles.messageCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Ionicons name={icon} size={26} color={theme.accent} />
        <AppText variant="title" style={styles.messageTitle}>
          {title}
        </AppText>
        <AppText variant="body" themeColor="textSecondary" style={styles.messageBody}>
          {message}
        </AppText>
        <View style={styles.messageActions}>
          {primaryAction && (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={primaryAction.label}
              onPress={primaryAction.onPress}
              scaleTo={0.98}
              style={[styles.primaryAction, { backgroundColor: theme.accent }]}>
              <AppText variant="bodyStrong" themeColor="onAccent">
                {primaryAction.label}
              </AppText>
            </PressableScale>
          )}
          {secondaryAction && (
            <Pressable
              accessibilityRole="button"
              onPress={secondaryAction.onPress}
              hitSlop={8}>
              <AppText variant="bodyStrong" themeColor="textSecondary">
                {secondaryAction.label}
              </AppText>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

export default function ReaderRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { books, ready } = useLibrary();
  const bookId = typeof id === 'string' ? id : undefined;
  const book = bookId ? books.find((item) => item.id === bookId) : undefined;

  let content: React.ReactNode;

  if (!ready) {
    content = (
      <View style={[styles.messageScreen, { backgroundColor: READER_BACKGROUND }]}>
        <ActivityIndicator color={ReaderColors.accent} />
      </View>
    );
  } else if (book) {
    content = <PdfReader key={book.id} book={book} />;
  } else {
    content = (
      <ReaderMessage
        icon="document-outline"
        title="Documento no disponible"
        message="Este documento ya no forma parte de tu biblioteca."
        primaryAction={{ label: 'Volver a la biblioteca', onPress: goBackToLibrary }}
      />
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar hidden />
      {content}
    </View>
  );
}

function PdfReader({ book }: { book: Book }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const {
    books,
    readerTabs,
    updateProgress,
    markOpened,
    removeBook,
    saveBook,
    activateReaderTab,
    closeReaderTab,
    addBookmark,
    updateBookmark,
    removeBookmark,
    getFileUri,
  } = useLibrary();

  useKeepAwake();

  const [initialPage] = useState(() => Math.max(1, book.lastPage));
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [pageCount, setPageCount] = useState(book.pageCount ?? 0);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [dim, setDim] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [fileAvailable] = useState(() => bookFileExists(book));
  const [goToOpen, setGoToOpen] = useState(false);
  const [goToText, setGoToText] = useState(String(initialPage));
  const [goToError, setGoToError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [bookmarkLabel, setBookmarkLabel] = useState('');
  const [editingBookmarkId, setEditingBookmarkId] = useState<string | null>(null);
  const [loadedPath, setLoadedPath] = useState<string | null>(null);
  const [hasTextLayer, setHasTextLayer] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [highlights, setHighlights] = useState<PdfHighlight[]>([]);

  const pdfRef = useRef<PdfViewRef>(null);
  // Keep the URI this reader mounted with. Saving copies the file to Guardados,
  // but the copy that is already open stays available until the reader closes.
  const [source] = useState(() => ({ uri: fileForBook(book).uri, cache: false as const }));

  const chromeOpacity = useSharedValue(1);
  const dimOpacity = useSharedValue(0);

  const chromeStyle = useAnimatedStyle(() => ({
    opacity: chromeOpacity.get(),
  }));

  const dimStyle = useAnimatedStyle(() => ({
    opacity: dimOpacity.get(),
  }));

  useEffect(() => {
    markOpened(book.id);
  }, [book.id, markOpened]);

  useEffect(() => {
    activateReaderTab(book.id);
  }, [activateReaderTab, book.id]);

  const openTabs = useMemo(
    () =>
      readerTabs
        .map((tabId) => books.find((item) => item.id === tabId))
        .filter((tab): tab is Book => Boolean(tab)),
    [books, readerTabs]
  );

  const goToPage = useCallback(
    (page: number) => {
      const max = pageCount || book.pageCount || 0;
      const target = Math.max(1, max > 0 ? Math.min(page, max) : page);

      pdfRef.current?.goToPage(target - 1);
      setCurrentPage(target);
      updateProgress(book.id, target, max || undefined);
    },
    [book.id, book.pageCount, pageCount, updateProgress]
  );

  useEffect(() => {
    let active = true;

    if (!loadedPath || pageCount <= 0) {
      return () => {
        active = false;
      };
    }

    hasEmbeddedText(loadedPath, pageCount)
      .then((found) => {
        if (active) {
          setHasTextLayer(found);
        }
      })
      .catch(() => {
        if (active) {
          setHasTextLayer(false);
        }
      });

    return () => {
      active = false;
    };
  }, [loadedPath, pageCount]);

  useEffect(() => {
    const query = searchQuery.trim();

    if (!searchOpen || !loadedPath || query.length < 2) {
      return;
    }

    let active = true;

    const timer = setTimeout(() => {
      void (async () => {
        if (!active) {
          return;
        }

        setSearching(true);
        setSearchError(null);

        try {
          const results = await searchDocumentText(loadedPath, query, pageCount);
          if (!active) {
            return;
          }
          setSearchResults(results);
          setHighlights(toHighlights(results));
        } catch {
          if (active) {
            setSearchResults([]);
            setHighlights([]);
            setSearchError('No se pudo completar la búsqueda.');
          }
        } finally {
          if (active) {
            setSearching(false);
          }
        }
      })();
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [loadedPath, pageCount, searchOpen, searchQuery]);

  const handleSave = () => {
    if (saving || book.isSaved) {
      return;
    }

    setSaving(true);
    saveBook(book.id)
      .then(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success))
      .catch((error: unknown) => {
        Alert.alert(
          'No se pudo guardar',
          error instanceof Error ? error.message : 'Inténtalo otra vez.'
        );
      })
      .finally(() => setSaving(false));
  };

  const selectTab = (id: string) => {
    if (id === book.id) {
      setTrayOpen(false);
      return;
    }

    activateReaderTab(id);
    setTrayOpen(false);
    router.setParams({ id });
    void Haptics.selectionAsync();
  };

  const closeTab = (id: string) => {
    const nextId = closeReaderTab(id);
    void Haptics.selectionAsync();

    if (id !== book.id) {
      return;
    }

    if (nextId) {
      router.setParams({ id: nextId });
    } else {
      goBackToLibrary();
    }
  };

  const currentBookmark = useMemo(
    () => book.bookmarks.find((bookmark) => bookmark.page === currentPage) ?? null,
    [book.bookmarks, currentPage]
  );

  const handleShare = async () => {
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

  const effectiveEditingBookmarkId = editingBookmarkId ?? currentBookmark?.id ?? null;

  const openBookmarks = () => {
    const pageBookmark = book.bookmarks.find((bookmark) => bookmark.page === currentPage) ?? null;
    setEditingBookmarkId(pageBookmark?.id ?? null);
    setBookmarkLabel(pageBookmark?.label ?? `Página ${currentPage}`);
    setBookmarksOpen(true);
  };

  const saveBookmark = () => {
    const label = bookmarkLabel.trim() || `Página ${currentPage}`;
    if (effectiveEditingBookmarkId) {
      updateBookmark(book.id, effectiveEditingBookmarkId, label);
    } else {
      addBookmark(book.id, currentPage, label);
    }
    setBookmarkLabel(label);
    void Haptics.selectionAsync();
  };

  const startEditBookmark = (bookmark: Bookmark) => {
    setEditingBookmarkId(bookmark.id);
    setBookmarkLabel(bookmark.label);
  };

  const goToBookmark = (bookmark: Bookmark) => {
    goToPage(bookmark.page);
    setBookmarksOpen(false);
    setChromeVisible(true);
    void Haptics.selectionAsync();
  };

  useEffect(() => {
    let active = true;

    AsyncStorage.getItem(DIM_STORAGE_KEY)
      .then((stored) => {
        const parsed = stored ? Number(stored) : 0;

        if (active && Number.isFinite(parsed)) {
          setDim(Math.min(0.6, Math.max(0, parsed)));
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    chromeOpacity.set(
      withTiming(chromeVisible ? 1 : 0, {
        duration: Duration.fade,
        easing: Ease.out,
        reduceMotion: ReduceMotion.System,
      })
    );
  }, [chromeOpacity, chromeVisible]);

  useEffect(() => {
    dimOpacity.set(
      withTiming(dim, {
        duration: Duration.fade,
        easing: Ease.out,
        reduceMotion: ReduceMotion.System,
      })
    );
  }, [dim, dimOpacity]);

  const cycleDim = () => {
    const currentIndex = DIM_LEVELS.findIndex((level) => Math.abs(level - dim) < 0.01);
    const next = DIM_LEVELS[(currentIndex + 1) % DIM_LEVELS.length];

    setDim(next);
    AsyncStorage.setItem(DIM_STORAGE_KEY, String(next)).catch(() => undefined);
    void Haptics.selectionAsync();
  };

  const openGoTo = () => {
    setGoToText(String(currentPage));
    setGoToError(null);
    setGoToOpen(true);
  };

  const submitGoTo = () => {
    const target = Number.parseInt(goToText, 10);

    if (!Number.isFinite(target) || target < 1) {
      setGoToError('Escribe un número de página válido.');
      return;
    }

    const max = pageCount || book.pageCount || 0;

    if (max > 0 && target > max) {
      setGoToError(`Este documento tiene ${max} páginas.`);
      return;
    }

    goToPage(target);
    setGoToOpen(false);
    setChromeVisible(true);
    void Haptics.selectionAsync();
  };

  const handleLoad = (event: { pageCount: number; path: string }) => {
    setPageCount(event.pageCount);
    setLoadedPath(event.path);
    setHasTextLayer(false);
    setHighlights([]);
    updateProgress(book.id, Math.min(currentPage, event.pageCount || currentPage), event.pageCount);
  };

  const handlePageChanged = (event: { page: number; pageCount: number }) => {
    const page = event.page + 1;

    setCurrentPage(page);
    setPageCount(event.pageCount);
    updateProgress(book.id, page, event.pageCount);
  };

  const openSearch = () => {
    setSearchQuery('');
    setSearchResults([]);
    setHighlights([]);
    setSearchError(null);
    setSearchOpen(true);
    setChromeVisible(true);
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setHighlights([]);
  };

  const handleSearchQueryChange = (query: string) => {
    setSearchQuery(query);
    setSearchResults([]);
    setHighlights([]);
    setSearchError(null);
  };

  const selectSearchResult = (result: SearchResult) => {
    goToPage(result.page + 1);
    setSearchOpen(false);
    setChromeVisible(true);
    void Haptics.selectionAsync();
  };

  const handleRetry = () => {
    setLoadError(null);
    setLoadedPath(null);
    setHasTextLayer(false);
    setHighlights([]);
    setReloadKey((key) => key + 1);
  };

  const handleRemoveMissing = () => {
    removeBook(book.id);
    goBackToLibrary();
  };

  if (!fileAvailable) {
    return (
      <ReaderMessage
        icon="cloud-offline-outline"
        title="El archivo ya no está disponible"
        message="La copia local de este PDF se perdió o fue eliminada. Puedes quitarlo de tu biblioteca."
        primaryAction={{ label: 'Quitar de la biblioteca', onPress: handleRemoveMissing }}
        secondaryAction={{ label: 'Volver', onPress: goBackToLibrary }}
      />
    );
  }

  return (
    <View style={styles.readerRoot}>
      <PdfView
        key={reloadKey}
        ref={pdfRef}
        source={source}
        initialPage={initialPage - 1}
        style={styles.pdf}
        fitPolicy="width"
        spacing={12}
        enablePaging={false}
        enableAnnotationRendering
        enableDoubleTapZoom
        maxScale={hasTextLayer ? MAX_SCALE_TEXT_PDF : MAX_SCALE_SCANNED_PDF}
        showsVerticalScrollIndicator={false}
        highlights={highlights}
        renderActivityIndicator={(progress: PdfLoadProgress | null) => {
          const percent =
            progress && progress.totalBytes && progress.totalBytes > 0
              ? Math.round((progress.loadedBytes / progress.totalBytes) * 100)
              : 0;

          return (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={ReaderColors.accent} />
              <AppText style={styles.loadingText}>
                {percent > 0 ? `Cargando ${percent}%` : 'Abriendo documento…'}
              </AppText>
            </View>
          );
        }}
        onLoad={handleLoad}
        onPageChange={handlePageChanged}
        onError={(error) => setLoadError(error.message || 'No se pudo leer el archivo.')}
        onPageTap={() => setChromeVisible((visible) => !visible)}
      />

      <Animated.View pointerEvents="none" style={[styles.dimOverlay, dimStyle]} />

      <Animated.View
        pointerEvents={chromeVisible ? 'box-none' : 'none'}
        style={[StyleSheet.absoluteFill, chromeStyle]}>
        <View
          style={[
            styles.topBar,
            {
              paddingTop: insets.top + 6,
              backgroundColor: 'rgba(14, 16, 15, 0.97)',
              borderBottomColor: ReaderColors.border,
            },
          ]}>
          <IconButton
            name="arrow-back"
            accessibilityLabel="Volver a la biblioteca"
            onPress={goBackToLibrary}
            color={ReaderColors.text}
            size={21}
          />

          <View style={styles.topTitle}>
            <AppText numberOfLines={1} style={styles.readerTitle}>
              {book.title}
            </AppText>
            <AppText style={styles.readerSubtitle}>
              {pageCount > 0 ? `Página ${currentPage} de ${pageCount}` : 'Abriendo documento…'}
            </AppText>
          </View>

          {hasTextLayer && (
            <IconButton
              name="search-outline"
              accessibilityLabel="Buscar texto"
              onPress={openSearch}
              color={ReaderColors.text}
              size={20}
            />
          )}

          <IconButton
            name="share-outline"
            accessibilityLabel="Compartir PDF"
            onPress={() => void handleShare()}
            color={ReaderColors.text}
            size={20}
          />

          {!book.isSaved && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Guardar en Guardados"
              accessibilityState={{ disabled: saving }}
              disabled={saving}
              onPress={handleSave}
              hitSlop={8}
              style={({ pressed }) => [
                styles.saveButton,
                pressed && styles.pressed,
                saving && styles.savingButton,
              ]}>
              <Ionicons name="download-outline" size={15} color={ReaderColors.accent} />
              <AppText style={styles.saveText}>{saving ? 'Guardando…' : 'Guardar'}</AppText>
            </Pressable>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ir a una página"
            onPress={openGoTo}
            hitSlop={8}
            style={({ pressed }) => [styles.goToButton, pressed && styles.pressed]}>
            <AppText style={styles.goToText}>Ir a…</AppText>
          </Pressable>
        </View>

        <View
          style={[
            styles.bottomBar,
            {
              paddingBottom: insets.bottom + 6,
              backgroundColor: 'rgba(14, 16, 15, 0.98)',
              borderTopColor: ReaderColors.border,
            },
          ]}>
          <ToolbarButton
            icon="chevron-back"
            label="Página anterior"
            disabled={currentPage <= 1}
            onPress={() => goToPage(Math.max(1, currentPage - 1))}
          />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ir a una página"
            onPress={openGoTo}
            style={({ pressed }) => [styles.pageBlock, pressed && styles.pressed]}>
            <AppText style={styles.pageNumber}>
              {currentPage}
              <AppText style={styles.pageTotal}> / {pageCount > 0 ? pageCount : '—'}</AppText>
            </AppText>
          </Pressable>

          <ToolbarButton
            icon="chevron-forward"
            label="Página siguiente"
            disabled={pageCount > 0 && currentPage >= pageCount}
            onPress={() => goToPage(currentPage + 1)}
          />

          <View style={styles.toolbarDivider} />

          <ToolbarButton
            icon={currentBookmark ? 'bookmark' : 'bookmark-outline'}
            label={currentBookmark ? 'Ver marcadores' : 'Añadir marcador'}
            active={Boolean(currentBookmark)}
            onPress={openBookmarks}
          />

          <ToolbarButton
            icon={dim > 0 ? 'moon' : 'moon-outline'}
            label={dim > 0 ? 'Quitar atenuación' : 'Atenuar pantalla'}
            active={dim > 0}
            onPress={cycleDim}
          />

          <ToolbarButton
            icon="albums-outline"
            label="Pestañas abiertas"
            onPress={() => setTrayOpen(true)}
          />
        </View>
      </Animated.View>

      <ReaderTabsTray
        tabs={openTabs}
        activeBookId={book.id}
        open={trayOpen}
        showHandle={!chromeVisible}
        onOpenChange={setTrayOpen}
        onSelect={selectTab}
        onCloseTab={closeTab}
      />

      {loadError && (
        <View style={styles.errorOverlay}>
          <View
            style={[styles.errorCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="alert-circle-outline" size={26} color={theme.accent} />
            <AppText variant="title" style={styles.messageTitle}>
              No se pudo abrir el PDF
            </AppText>
            <AppText variant="body" themeColor="textSecondary" style={styles.messageBody}>
              {loadError}
            </AppText>
            <View style={styles.messageActions}>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Reintentar"
                onPress={handleRetry}
                scaleTo={0.98}
                style={[styles.primaryAction, { backgroundColor: theme.accent }]}>
                <AppText variant="bodyStrong" themeColor="onAccent">
                  Reintentar
                </AppText>
              </PressableScale>
              <Pressable accessibilityRole="button" onPress={goBackToLibrary} hitSlop={8}>
                <AppText variant="bodyStrong" themeColor="textSecondary">
                  Volver
                </AppText>
              </Pressable>
            </View>
          </View>
        </View>
      )}

      <BookmarksModal
        visible={bookmarksOpen}
        currentPage={currentPage}
        bookmarks={book.bookmarks}
        label={bookmarkLabel}
        editing={effectiveEditingBookmarkId !== null}
        onChangeLabel={setBookmarkLabel}
        onSave={saveBookmark}
        onClose={() => {
          setBookmarksOpen(false);
          setEditingBookmarkId(null);
        }}
        onGoTo={goToBookmark}
        onEdit={startEditBookmark}
        onDelete={(bookmarkId) => {
          removeBookmark(book.id, bookmarkId);
          if (editingBookmarkId === bookmarkId) {
            setEditingBookmarkId(null);
            setBookmarkLabel(`Página ${currentPage}`);
          }
          void Haptics.selectionAsync();
        }}
      />

      <GoToPageModal
        visible={goToOpen}
        value={goToText}
        error={goToError}
        pageCount={pageCount}
        onChangeText={(text) => {
          setGoToText(text.replace(/[^0-9]/g, ''));
          setGoToError(null);
        }}
        onClose={() => setGoToOpen(false)}
        onSubmit={submitGoTo}
      />

      <ReaderSearch
        visible={searchOpen}
        query={searchQuery}
        results={searchResults}
        searching={searching}
        error={searchError}
        onChangeQuery={handleSearchQueryChange}
        onClose={closeSearch}
        onSelectResult={selectSearchResult}
      />
    </View>
  );
}

function ToolbarButton({
  icon,
  label,
  onPress,
  disabled = false,
  active = false,
}: {
  icon: IoniconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      scaleTo={0.92}
      style={[
        styles.toolButton,
        active && styles.toolButtonActive,
        disabled && styles.toolButtonDisabled,
      ]}>
      <Ionicons
        name={icon}
        size={20}
        color={active ? ReaderColors.accent : ReaderColors.text}
      />
    </PressableScale>
  );
}

function BookmarksModal({
  visible,
  currentPage,
  bookmarks,
  label,
  editing,
  onChangeLabel,
  onSave,
  onClose,
  onGoTo,
  onEdit,
  onDelete,
}: {
  visible: boolean;
  currentPage: number;
  bookmarks: Bookmark[];
  label: string;
  editing: boolean;
  onChangeLabel: (text: string) => void;
  onSave: () => void;
  onClose: () => void;
  onGoTo: (bookmark: Bookmark) => void;
  onEdit: (bookmark: Bookmark) => void;
  onDelete: (bookmarkId: string) => void;
}) {
  const theme = useTheme();

  return (
    <Modal animationType="fade" transparent statusBarTranslucent visible={visible} onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalRoot}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0, 0, 0, 0.64)' }]}
        />
        <View style={[styles.modalCard, styles.bookmarksCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.modalHeader}>
            <AppText variant="title">Marcadores</AppText>
            <AppText variant="caption" themeColor="textSecondary">
              Guarda páginas importantes y ponles un nombre.
            </AppText>
          </View>

          <TextInput
            value={label}
            onChangeText={onChangeLabel}
            onSubmitEditing={onSave}
            placeholder={`Nombre (p. ej. Página ${currentPage})`}
            placeholderTextColor={theme.textMuted}
            selectionColor={theme.accent}
            returnKeyType="done"
            maxLength={60}
            underlineColorAndroid="transparent"
            style={[
              styles.bookmarkInput,
              {
                color: theme.text,
                borderBottomColor: theme.borderStrong,
                fontFamily: FontFamily.body,
              },
            ]}
          />

          <View style={styles.bookmarkActions}>
            <AppText variant="caption" themeColor="textMuted" style={styles.bookmarkCurrent}>
              Página actual: {currentPage}
            </AppText>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={editing ? 'Guardar cambios del marcador' : 'Añadir marcador'}
              onPress={onSave}
              scaleTo={0.98}
              style={[styles.bookmarkSave, { backgroundColor: theme.accent }]}>
              <AppText variant="bodyStrong" themeColor="onAccent">
                {editing ? 'Guardar' : 'Añadir'}
              </AppText>
            </PressableScale>
          </View>

          <ScrollView style={styles.bookmarkList} contentContainerStyle={styles.bookmarkListContent}>
            {bookmarks.length === 0 ? (
              <AppText variant="body" themeColor="textSecondary" style={styles.bookmarkEmpty}>
                Aún no hay marcadores.
              </AppText>
            ) : (
              bookmarks.map((bookmark) => (
                <View
                  key={bookmark.id}
                  style={[styles.bookmarkRow, { borderBottomColor: theme.border }]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Ir a ${bookmark.label}, página ${bookmark.page}`}
                    onPress={() => onGoTo(bookmark)}
                    style={({ pressed }) => [styles.bookmarkMain, pressed && styles.pressed]}>
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {bookmark.label}
                    </AppText>
                    <AppText variant="caption" themeColor="textSecondary">
                      Página {bookmark.page}
                    </AppText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Renombrar ${bookmark.label}`}
                    onPress={() => onEdit(bookmark)}
                    hitSlop={8}
                    style={({ pressed }) => [styles.bookmarkIcon, pressed && styles.pressed]}>
                    <Ionicons name="pencil-outline" size={17} color={theme.textSecondary} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Eliminar ${bookmark.label}`}
                    onPress={() => onDelete(bookmark.id)}
                    hitSlop={8}
                    style={({ pressed }) => [styles.bookmarkIcon, pressed && styles.pressed]}>
                    <Ionicons name="trash-outline" size={17} color={theme.danger} />
                  </Pressable>
                </View>
              ))
            )}
          </ScrollView>

          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            hitSlop={8}
            style={({ pressed }) => [styles.modalCancel, styles.bookmarkClose, pressed && styles.pressed]}>
            <AppText variant="bodyStrong" themeColor="textSecondary">
              Cerrar
            </AppText>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function GoToPageModal({
  visible,
  value,
  error,
  pageCount,
  onChangeText,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  value: string;
  error: string | null;
  pageCount: number;
  onChangeText: (text: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const theme = useTheme();

  return (
    <Modal
      animationType="fade"
      transparent
      statusBarTranslucent
      visible={visible}
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalRoot}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0, 0, 0, 0.64)' }]}
        />

        <View
          style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.modalHeader}>
            <AppText variant="title">Ir a una página</AppText>
            <AppText variant="caption" themeColor="textSecondary">
              {pageCount > 0
                ? `Este documento tiene ${pageCount} páginas.`
                : 'Escribe el número de página al que quieres saltar.'}
            </AppText>
          </View>

          <TextInput
            autoFocus
            value={value}
            onChangeText={onChangeText}
            onSubmitEditing={onSubmit}
            keyboardType="number-pad"
            returnKeyType="go"
            maxLength={5}
            selectTextOnFocus
            placeholder="Número de página"
            placeholderTextColor={theme.textMuted}
            selectionColor={theme.accent}
            underlineColorAndroid="transparent"
            style={[
              styles.modalInput,
              {
                color: theme.text,
                borderBottomColor: theme.borderStrong,
                fontFamily: FontFamily.bodySemiBold,
              },
            ]}
          />

          {error && (
            <AppText variant="caption" themeColor="danger">
              {error}
            </AppText>
          )}

          <View style={styles.modalActions}>
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              hitSlop={8}
              style={({ pressed }) => [styles.modalCancel, pressed && styles.pressed]}>
              <AppText variant="bodyStrong" themeColor="textSecondary">
                Cancelar
              </AppText>
            </Pressable>

            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Ir a la página"
              onPress={onSubmit}
              scaleTo={0.98}
              style={[styles.modalSubmit, { backgroundColor: theme.accent }]}>
              <AppText variant="bodyStrong" themeColor="onAccent">
                Ir a la página
              </AppText>
            </PressableScale>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: READER_BACKGROUND,
  },
  readerRoot: {
    flex: 1,
    backgroundColor: READER_BACKGROUND,
  },
  pdf: {
    flex: 1,
    width: '100%',
    backgroundColor: READER_BACKGROUND,
  },
  pdfProgress: {
    backgroundColor: READER_BACKGROUND,
  },
  loadingBox: {
    alignItems: 'center',
    gap: Spacing.md,
  },
  loadingText: {
    color: ReaderColors.textMuted,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 12,
    lineHeight: 18,
  },
  dimOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#000000',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  topTitle: {
    flex: 1,
    gap: 1,
  },
  readerTitle: {
    color: ReaderColors.text,
    fontFamily: FontFamily.display,
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.2,
  },
  readerSubtitle: {
    color: ReaderColors.textMuted,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 11.5,
    lineHeight: 15,
    fontVariant: ['tabular-nums'],
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 40,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.sm,
    backgroundColor: 'rgba(154, 199, 178, 0.12)',
  },
  savingButton: {
    opacity: 0.6,
  },
  saveText: {
    color: ReaderColors.accent,
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 12.5,
    lineHeight: 17,
  },
  goToButton: {
    height: 40,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goToText: {
    color: ReaderColors.accent,
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 13,
    lineHeight: 18,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  toolButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolButtonActive: {
    backgroundColor: 'rgba(154, 199, 178, 0.13)',
  },
  toolButtonDisabled: {
    opacity: 0.26,
  },
  pageBlock: {
    minWidth: 92,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageNumber: {
    color: ReaderColors.text,
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 15,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  pageTotal: {
    color: ReaderColors.textMuted,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 11,
  },
  toolbarDivider: {
    width: StyleSheet.hairlineWidth,
    height: 22,
    backgroundColor: ReaderColors.borderStrong,
    marginHorizontal: 2,
  },
  pressed: {
    opacity: 0.6,
  },
  errorOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(8, 10, 9, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  errorCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  messageScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  messageCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  messageTitle: {
    textAlign: 'center',
    fontSize: 22,
    lineHeight: 28,
  },
  messageBody: {
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  messageActions: {
    width: '100%',
    alignItems: 'center',
    gap: Spacing.md,
    marginTop: Spacing.xs,
  },
  primaryAction: {
    height: 48,
    width: '100%',
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  modalRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  modalHeader: {
    gap: Spacing.xs,
  },
  modalInput: {
    height: 54,
    borderBottomWidth: 1,
    paddingHorizontal: 0,
    paddingVertical: 0,
    fontSize: 22,
  },
  modalActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  modalCancel: {
    height: 46,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSubmit: {
    flex: 1,
    height: 46,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookmarksCard: {
    maxWidth: 380,
    maxHeight: '78%',
  },
  bookmarkInput: {
    height: 44,
    borderBottomWidth: 1,
    paddingHorizontal: 0,
    paddingVertical: 0,
    fontSize: 16,
  },
  bookmarkActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  bookmarkCurrent: {
    flex: 1,
  },
  bookmarkSave: {
    height: 38,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookmarkList: {
    flexGrow: 0,
  },
  bookmarkListContent: {
    gap: 0,
  },
  bookmarkEmpty: {
    textAlign: 'center',
    paddingVertical: Spacing.lg,
  },
  bookmarkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: Spacing.xs,
  },
  bookmarkMain: {
    flex: 1,
    gap: 2,
    paddingVertical: 2,
  },
  bookmarkIcon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookmarkClose: {
    alignSelf: 'flex-end',
  },
});
