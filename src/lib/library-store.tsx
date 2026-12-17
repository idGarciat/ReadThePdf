import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { fs as blobFs } from 'react-native-blob-util';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { createBookId, stripPdfExtension } from '@/lib/format';
import {
  deleteBookFile,
  ensurePdfDirectory,
  fileForBook,
  PDF_DIRECTORY,
  RECENT_PDF_DIRECTORY,
} from '@/lib/library-files';
import type { Book, Bookmark, ImportOutcome } from '@/types/library';

type StoredBook = Omit<Book, 'isSaved' | 'bookmarks'> & {
  isSaved?: boolean;
  bookmarks?: unknown;
};
type StoredReaderTabs = { bookIds: string[]; activeBookId: string | null };

const STORAGE_KEY = 'readthepdf.library.v1';
const READER_TABS_STORAGE_KEY = 'readthepdf.reader-tabs.v1';
const SAVE_DEBOUNCE_MS = 250;
const MAX_BOOKMARK_LABEL = 60;

type LibraryContextValue = {
  books: Book[];
  ready: boolean;
  importing: boolean;
  totalSize: number;
  readerTabs: string[];
  activeReaderTabId: string | null;
  readerTabsReady: boolean;
  importBooks: () => Promise<ImportOutcome>;
  receiveExternalPdf: (uri: string) => Promise<Book>;
  saveBook: (id: string) => Promise<Book>;
  activateReaderTab: (id: string) => void;
  closeReaderTab: (id: string) => string | null;
  consumeRestoredReaderTab: () => string | null;
  removeBook: (id: string) => void;
  renameBook: (id: string, title: string) => void;
  markOpened: (id: string) => void;
  updateProgress: (id: string, page: number, pageCount?: number) => void;
  addBookmark: (id: string, page: number, label: string) => void;
  updateBookmark: (id: string, bookmarkId: string, label: string) => void;
  removeBookmark: (id: string, bookmarkId: string) => void;
  getFileUri: (book: Pick<Book, 'fileName' | 'isSaved'>) => string;
};

const LibraryContext = createContext<LibraryContextValue | null>(null);

function isBook(value: unknown): value is StoredBook {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.fileName === 'string' &&
    typeof candidate.size === 'number' &&
    typeof candidate.addedAt === 'number' &&
    (candidate.isSaved === undefined || typeof candidate.isSaved === 'boolean')
  );
}

function normalizeBookmarks(value: unknown): Bookmark[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seenIds = new Set<string>();
  const bookmarks: Bookmark[] = [];

  for (const item of value) {
    if (typeof item !== 'object' || item === null) {
      continue;
    }

    const candidate = item as Record<string, unknown>;
    if (typeof candidate.id !== 'string' || typeof candidate.page !== 'number') {
      continue;
    }

    const page = Math.max(1, Math.floor(candidate.page));
    if (!Number.isFinite(page) || seenIds.has(candidate.id)) {
      continue;
    }

    const rawLabel = typeof candidate.label === 'string' ? candidate.label.trim() : '';
    const label = (rawLabel || `Página ${page}`).slice(0, MAX_BOOKMARK_LABEL);
    const createdAt =
      typeof candidate.createdAt === 'number' && Number.isFinite(candidate.createdAt)
        ? candidate.createdAt
        : 0;

    seenIds.add(candidate.id);
    bookmarks.push({ id: candidate.id, page, label, createdAt });
  }

  return bookmarks.sort((a, b) => a.page - b.page || a.createdAt - b.createdAt);
}

function normalizeBook(book: StoredBook): Book {
  return {
    ...book,
    isSaved: book.isSaved ?? true,
    title: book.title.trim() || 'Documento sin título',
    pageCount: book.pageCount && book.pageCount > 0 ? book.pageCount : null,
    lastPage: Math.max(1, Math.floor(book.lastPage || 1)),
    lastOpenedAt: book.lastOpenedAt ?? null,
    bookmarks: normalizeBookmarks(book.bookmarks),
  };
}

function fingerprint(title: string, size: number): string {
  return `${title.toLocaleLowerCase()}|${size}`;
}

function reconcileBookCopies(book: Book): Book {
  const savedCopy = new File(PDF_DIRECTORY, book.fileName);
  const recentCopy = new File(RECENT_PDF_DIRECTORY, book.fileName);

  try {
    if (book.isSaved && recentCopy.exists) {
      recentCopy.delete();
    } else if (!book.isSaved && !recentCopy.exists && savedCopy.exists) {
      // Recover a Save operation interrupted after the file copy but before metadata persisted.
      return { ...book, isSaved: true };
    } else if (!book.isSaved && recentCopy.exists && savedCopy.exists) {
      // A stale saved copy means metadata was not committed; keep the Recent copy authoritative.
      savedCopy.delete();
    }
  } catch {
    // File availability is checked again when the user opens a document.
  }

  return book;
}

function parseReaderTabs(raw: string | null): StoredReaderTabs {
  if (!raw) {
    return { bookIds: [], activeBookId: null };
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (typeof parsed !== 'object' || parsed === null) {
      return { bookIds: [], activeBookId: null };
    }

    const candidate = parsed as Record<string, unknown>;
    const bookIds = Array.isArray(candidate.bookIds)
      ? [...new Set(candidate.bookIds.filter((id): id is string => typeof id === 'string'))]
      : [];
    const activeBookId =
      typeof candidate.activeBookId === 'string' && bookIds.includes(candidate.activeBookId)
        ? candidate.activeBookId
        : (bookIds[bookIds.length - 1] ?? null);

    return { bookIds, activeBookId };
  } catch {
    return { bookIds: [], activeBookId: null };
  }
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [books, setBooks] = useState<Book[]>([]);
  const [ready, setReady] = useState(false);
  const [importing, setImporting] = useState(false);
  const [readerTabs, setReaderTabs] = useState<string[]>([]);
  const [activeReaderTabId, setActiveReaderTabId] = useState<string | null>(null);
  const [readerTabsReady, setReaderTabsReady] = useState(false);
  const pendingExternalImports = useRef(new Map<string, Promise<Book>>());
  const readerOpenedThisSession = useRef(false);
  const initialReaderRestoreConsumed = useRef(false);

  useEffect(() => {
    let active = true;

    async function hydrate() {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);

        if (raw) {
          const parsed: unknown = JSON.parse(raw);

          if (Array.isArray(parsed)) {
            const validBooks = parsed.filter(isBook).map(normalizeBook).map(reconcileBookCopies);

            if (active) {
              setBooks(validBooks);
            }
          }
        }
      } catch {
        // A corrupted store should not block the app; start with an empty library.
      } finally {
        if (active) {
          setReady(true);
        }
      }
    }

    hydrate();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    AsyncStorage.getItem(READER_TABS_STORAGE_KEY)
      .then((raw) => {
        if (!active) {
          return;
        }

        const restored = parseReaderTabs(raw);
        setReaderTabs(restored.bookIds);
        setActiveReaderTabId(restored.activeBookId);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) {
          setReaderTabsReady(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || !readerTabsReady) {
      return;
    }

    const timeout = setTimeout(() => {
      AsyncStorage.setItem(
        READER_TABS_STORAGE_KEY,
        JSON.stringify({ bookIds: readerTabs, activeBookId: activeReaderTabId })
      ).catch(() => undefined);
    }, SAVE_DEBOUNCE_MS);

    return () => clearTimeout(timeout);
  }, [activeReaderTabId, readerTabs, readerTabsReady, ready]);

  useEffect(() => {
    if (!ready) {
      return;
    }

    const timeout = setTimeout(() => {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(books)).catch(() => undefined);
    }, SAVE_DEBOUNCE_MS);

    return () => clearTimeout(timeout);
  }, [books, ready]);

  const saveBook = useCallback(
    async (id: string): Promise<Book> => {
      const target = books.find((book) => book.id === id);

      if (!target) {
        throw new Error('Este documento ya no está en Recientes.');
      }

      if (target.isSaved) {
        return target;
      }

      const source = fileForBook(target);
      const destination = fileForBook({ ...target, isSaved: true });
      ensurePdfDirectory(true);

      try {
        if (destination.exists && destination.size !== target.size) {
          destination.delete();
        }

        if (!destination.exists) {
          await source.copy(destination);
        }
      } catch {
        if (destination.exists && destination.size <= 0) {
          destination.delete();
        }
        throw new Error('No se pudo guardar el PDF. Inténtalo otra vez.');
      }

      if (destination.size <= 0) {
        destination.delete();
        throw new Error('El PDF está vacío o no se pudo leer.');
      }

      const savedBook: Book = { ...target, isSaved: true, addedAt: Date.now() };
      setBooks((previous) => previous.map((book) => (book.id === id ? savedBook : book)));
      return savedBook;
    },
    [books]
  );

  const importBooks = useCallback(async (): Promise<ImportOutcome> => {
    if (importing) {
      return { imported: 0, skipped: 0, canceled: true };
    }

    const picked = await DocumentPicker.getDocumentAsync({
      type: 'application/pdf',
      multiple: true,
      copyToCacheDirectory: true,
    });

    if (picked.canceled) {
      return { imported: 0, skipped: 0, canceled: true };
    }

    setImporting(true);

    try {
      ensurePdfDirectory();

      const knownBooks = new Map(
        books.map((book) => [fingerprint(book.title, book.size), book] as const)
      );
      const additions: Book[] = [];
      let promoted = 0;
      let skipped = 0;

      for (const asset of picked.assets) {
        const title = stripPdfExtension(asset.name);
        const declaredSize = asset.size ?? 0;
        const assetFingerprint = fingerprint(title, declaredSize);

        const existingBook = knownBooks.get(assetFingerprint);

        if (existingBook) {
          if (!existingBook.isSaved) {
            const savedBook = await saveBook(existingBook.id);
            knownBooks.set(assetFingerprint, savedBook);
            promoted += 1;
          } else {
            skipped += 1;
          }
          continue;
        }

        const id = createBookId();
        const fileName = `${id}.pdf`;

        try {
          await new File(asset.uri).copy(new File(PDF_DIRECTORY, fileName));
        } catch {
          skipped += 1;
          continue;
        }

        const storedSize = asset.size ?? new File(PDF_DIRECTORY, fileName).size ?? 0;

        additions.push({
          id,
          title,
          fileName,
          isSaved: true,
          size: storedSize,
          pageCount: null,
          lastPage: 1,
          addedAt: Date.now(),
          lastOpenedAt: null,
          bookmarks: [],
        });
        knownBooks.set(fingerprint(title, storedSize), additions[additions.length - 1]);
      }

      if (additions.length > 0) {
        setBooks((previous) => [...additions, ...previous]);
      }

      return { imported: additions.length + promoted, skipped, canceled: false };
    } finally {
      setImporting(false);
    }
  }, [books, importing, saveBook]);

  const receiveExternalPdf = useCallback(
    (uri: string): Promise<Book> => {
      const existingImport = pendingExternalImports.current.get(uri);

      if (existingImport) {
        return existingImport;
      }

      const importTask = (async () => {
        let source: File;
        let sourceName: string;
        let sourceType: string;

        try {
          const metadata = await blobFs.stat(uri);
          source = new File(uri);
          const readable = source.exists;
          sourceName = metadata.filename?.trim() || source.name;
          sourceType = source.type.toLocaleLowerCase();

          if (!readable) {
            throw new Error('El archivo ya no está disponible.');
          }
        } catch {
          throw new Error(
            'Android no pudo dar acceso al PDF. Vuelve al archivo e inténtalo otra vez.'
          );
        }

        const hasPdfExtension = /\.pdf$/i.test(sourceName);
        const hasPdfMimeType =
          sourceType === 'application/pdf' || sourceType === 'application/x-pdf';

        if (!hasPdfExtension && !hasPdfMimeType) {
          throw new Error('El archivo recibido no parece ser un PDF.');
        }

        const safeName = sourceName
          .replace(/[\\/]/g, ' ')
          .replace(/[\u0000-\u001F\u007F]/g, '')
          .trim();
        const title = stripPdfExtension(safeName || 'Documento recibido.pdf');

        ensurePdfDirectory(false);

        const id = createBookId();
        const fileName = `${id}.pdf`;
        const destination = fileForBook({ fileName, isSaved: false });

        try {
          await source.copy(destination);
        } catch {
          if (destination.exists) {
            destination.delete();
          }

          throw new Error(
            'No se pudo copiar el PDF. Vuelve al archivo e inténtalo otra vez.'
          );
        }

        const storedSize = destination.size;

        if (storedSize <= 0) {
          destination.delete();
          throw new Error('El PDF está vacío o no se pudo leer.');
        }

        const existingBook = books.find(
          (book) => fingerprint(book.title, book.size) === fingerprint(title, storedSize)
        );

        if (existingBook) {
          destination.delete();
          return existingBook;
        }

        const now = Date.now();
        const book: Book = {
          id,
          title,
          fileName,
          isSaved: false,
          size: storedSize,
          pageCount: null,
          lastPage: 1,
          addedAt: now,
          lastOpenedAt: now,
          bookmarks: [],
        };

        setBooks((previous) => [book, ...previous]);
        return book;
      })();

      const trackedTask = importTask.finally(() => {
        if (pendingExternalImports.current.get(uri) === trackedTask) {
          pendingExternalImports.current.delete(uri);
        }
      });

      pendingExternalImports.current.set(uri, trackedTask);
      return trackedTask;
    },
    [books]
  );

  const activateReaderTab = useCallback((id: string) => {
    readerOpenedThisSession.current = true;
    setReaderTabs((previous) => (previous.includes(id) ? previous : [...previous, id]));
    setActiveReaderTabId(id);
  }, []);

  const consumeRestoredReaderTab = useCallback((): string | null => {
    if (initialReaderRestoreConsumed.current) {
      return null;
    }

    initialReaderRestoreConsumed.current = true;
    return readerOpenedThisSession.current ? null : activeReaderTabId;
  }, [activeReaderTabId]);

  const closeReaderTab = useCallback(
    (id: string): string | null => {
      const nextTabs = readerTabs.filter((tabId) => tabId !== id);
      const nextActiveId = activeReaderTabId === id
        ? (nextTabs[nextTabs.length - 1] ?? null)
        : activeReaderTabId;

      setReaderTabs(nextTabs);
      setActiveReaderTabId(nextActiveId);
      return nextActiveId;
    },
    [activeReaderTabId, readerTabs]
  );

  const removeBook = useCallback(
    (id: string) => {
      const target = books.find((book) => book.id === id);

      if (target) {
        deleteBookFile(target);
      }

      const remainingTabs = readerTabs.filter((tabId) => tabId !== id);
      setReaderTabs(remainingTabs);
      setActiveReaderTabId((previous) =>
        previous === id ? (remainingTabs[remainingTabs.length - 1] ?? null) : previous
      );
      setBooks((previous) => previous.filter((book) => book.id !== id));
    },
    [books, readerTabs]
  );

  const renameBook = useCallback((id: string, title: string) => {
    const nextTitle = title.trim();

    if (!nextTitle) {
      return;
    }

    setBooks((previous) =>
      previous.map((book) => (book.id === id ? { ...book, title: nextTitle } : book))
    );
  }, []);

  const markOpened = useCallback((id: string) => {
    const now = Date.now();

    setBooks((previous) => {
      let changed = false;
      const next = previous.map((book) => {
        if (book.id !== id || (book.lastOpenedAt && now - book.lastOpenedAt < 1500)) {
          return book;
        }

        changed = true;
        return { ...book, lastOpenedAt: now };
      });

      return changed ? next : previous;
    });
  }, []);

  const updateProgress = useCallback((id: string, pageInput: number, pageCount?: number) => {
    const page = Math.max(1, Math.floor(pageInput));
    const count = pageCount && pageCount > 0 ? Math.floor(pageCount) : undefined;

    setBooks((previous) => {
      let changed = false;
      const next = previous.map((book) => {
        if (book.id !== id) {
          return book;
        }

        const nextPageCount = count ?? book.pageCount;

        if (book.lastPage === page && book.pageCount === nextPageCount) {
          return book;
        }

        changed = true;
        return { ...book, lastPage: page, pageCount: nextPageCount };
      });

      return changed ? next : previous;
    });
  }, []);

  const addBookmark = useCallback((id: string, pageInput: number, labelInput: string) => {
    const page = Math.max(1, Math.floor(pageInput));
    const label = (labelInput.trim() || `Página ${page}`).slice(0, MAX_BOOKMARK_LABEL);

    setBooks((previous) =>
      previous.map((book) => {
        if (book.id !== id) {
          return book;
        }

        const existing = book.bookmarks.find((bookmark) => bookmark.page === page);
        if (existing) {
          if (existing.label === label) {
            return book;
          }
          return {
            ...book,
            bookmarks: book.bookmarks.map((bookmark) =>
              bookmark.id === existing.id ? { ...bookmark, label } : bookmark
            ),
          };
        }

        const bookmark: Bookmark = {
          id: createBookId(),
          page,
          label,
          createdAt: Date.now(),
        };

        return {
          ...book,
          bookmarks: [...book.bookmarks, bookmark].sort(
            (a, b) => a.page - b.page || a.createdAt - b.createdAt
          ),
        };
      })
    );
  }, []);

  const updateBookmark = useCallback((id: string, bookmarkId: string, labelInput: string) => {
    const label = labelInput.trim().slice(0, MAX_BOOKMARK_LABEL);
    if (!label) {
      return;
    }

    setBooks((previous) =>
      previous.map((book) => {
        if (book.id !== id) {
          return book;
        }

        let changed = false;
        const bookmarks = book.bookmarks.map((bookmark) => {
          if (bookmark.id !== bookmarkId || bookmark.label === label) {
            return bookmark;
          }

          changed = true;
          return { ...bookmark, label };
        });

        return changed ? { ...book, bookmarks } : book;
      })
    );
  }, []);

  const removeBookmark = useCallback((id: string, bookmarkId: string) => {
    setBooks((previous) =>
      previous.map((book) => {
        if (book.id !== id) {
          return book;
        }

        const bookmarks = book.bookmarks.filter((bookmark) => bookmark.id !== bookmarkId);
        return bookmarks.length === book.bookmarks.length ? book : { ...book, bookmarks };
      })
    );
  }, []);

  const getFileUri = useCallback(
    (book: Pick<Book, 'fileName' | 'isSaved'>) => fileForBook(book).uri,
    []
  );

  const totalSize = useMemo(() => books.reduce((sum, book) => sum + book.size, 0), [books]);

  return (
    <LibraryContext.Provider
      value={{
        books,
        ready,
        importing,
        totalSize,
        readerTabs,
        activeReaderTabId,
        readerTabsReady,
        importBooks,
        receiveExternalPdf,
        saveBook,
        activateReaderTab,
        closeReaderTab,
        consumeRestoredReaderTab,
        removeBook,
        renameBook,
        markOpened,
        updateProgress,
        addBookmark,
        updateBookmark,
        removeBookmark,
        getFileUri,
      }}>
      {children}
    </LibraryContext.Provider>
  );
}

export function useLibrary(): LibraryContextValue {
  const value = useContext(LibraryContext);

  if (!value) {
    throw new Error('useLibrary must be used inside a LibraryProvider');
  }

  return value;
}
