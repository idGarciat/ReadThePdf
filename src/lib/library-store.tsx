import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { createBookId, stripPdfExtension } from '@/lib/format';
import { deleteBookFile, ensurePdfDirectory, fileForBook, PDF_DIRECTORY } from '@/lib/library-files';
import type { Book, ImportOutcome } from '@/types/library';

const STORAGE_KEY = 'readthepdf.library.v1';
const SAVE_DEBOUNCE_MS = 250;

type LibraryContextValue = {
  books: Book[];
  ready: boolean;
  importing: boolean;
  totalSize: number;
  importBooks: () => Promise<ImportOutcome>;
  removeBook: (id: string) => void;
  renameBook: (id: string, title: string) => void;
  markOpened: (id: string) => void;
  updateProgress: (id: string, page: number, pageCount?: number) => void;
  getFileUri: (book: Pick<Book, 'fileName'>) => string;
};

const LibraryContext = createContext<LibraryContextValue | null>(null);

function isBook(value: unknown): value is Book {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.fileName === 'string' &&
    typeof candidate.size === 'number' &&
    typeof candidate.addedAt === 'number'
  );
}

function normalizeBook(book: Book): Book {
  return {
    ...book,
    title: book.title.trim() || 'Documento sin título',
    pageCount: book.pageCount && book.pageCount > 0 ? book.pageCount : null,
    lastPage: Math.max(1, Math.floor(book.lastPage || 1)),
    lastOpenedAt: book.lastOpenedAt ?? null,
  };
}

function fingerprint(title: string, size: number): string {
  return `${title.toLocaleLowerCase()}|${size}`;
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [books, setBooks] = useState<Book[]>([]);
  const [ready, setReady] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    let active = true;

    async function hydrate() {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);

        if (raw) {
          const parsed: unknown = JSON.parse(raw);

          if (Array.isArray(parsed)) {
            const validBooks = parsed.filter(isBook).map(normalizeBook);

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
    if (!ready) {
      return;
    }

    const timeout = setTimeout(() => {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(books)).catch(() => undefined);
    }, SAVE_DEBOUNCE_MS);

    return () => clearTimeout(timeout);
  }, [books, ready]);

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

      const knownFingerprints = new Set(books.map((book) => fingerprint(book.title, book.size)));
      const additions: Book[] = [];
      let skipped = 0;

      for (const asset of picked.assets) {
        const title = stripPdfExtension(asset.name);
        const declaredSize = asset.size ?? 0;
        const assetFingerprint = fingerprint(title, declaredSize);

        if (knownFingerprints.has(assetFingerprint)) {
          skipped += 1;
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
          size: storedSize,
          pageCount: null,
          lastPage: 1,
          addedAt: Date.now(),
          lastOpenedAt: null,
        });
        knownFingerprints.add(fingerprint(title, storedSize));
      }

      if (additions.length > 0) {
        setBooks((previous) => [...additions, ...previous]);
      }

      return { imported: additions.length, skipped, canceled: false };
    } finally {
      setImporting(false);
    }
  }, [books, importing]);

  const removeBook = useCallback(
    (id: string) => {
      const target = books.find((book) => book.id === id);

      if (target) {
        deleteBookFile(target);
      }

      setBooks((previous) => previous.filter((book) => book.id !== id));
    },
    [books]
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

  const getFileUri = useCallback((book: Pick<Book, 'fileName'>) => fileForBook(book).uri, []);

  const totalSize = useMemo(() => books.reduce((sum, book) => sum + book.size, 0), [books]);

  return (
    <LibraryContext.Provider
      value={{
        books,
        ready,
        importing,
        totalSize,
        importBooks,
        removeBook,
        renameBook,
        markOpened,
        updateProgress,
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
