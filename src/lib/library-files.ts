import { Directory, File, Paths } from 'expo-file-system';

import type { Book } from '@/types/library';

/** PDFs the user explicitly saved to Guardados. */
export const PDF_DIRECTORY = new Directory(Paths.document, 'pdfs');
/** Persistent private copies of external PDFs that have not been saved to Guardados. */
export const RECENT_PDF_DIRECTORY = new Directory(Paths.document, 'recent-pdfs');

export function ensurePdfDirectory(isSaved = true): void {
  const directory = isSaved ? PDF_DIRECTORY : RECENT_PDF_DIRECTORY;
  directory.create({ intermediates: true, idempotent: true });
}

export function fileForBook(book: Pick<Book, 'fileName' | 'isSaved'>): File {
  return new File(book.isSaved ? PDF_DIRECTORY : RECENT_PDF_DIRECTORY, book.fileName);
}

export function bookFileExists(book: Pick<Book, 'fileName' | 'isSaved'>): boolean {
  try {
    return fileForBook(book).exists;
  } catch {
    return false;
  }
}

/** Delete both possible copies to recover safely from an interrupted Save operation. */
export function deleteBookFile(book: Pick<Book, 'fileName' | 'isSaved'>): void {
  for (const directory of [PDF_DIRECTORY, RECENT_PDF_DIRECTORY]) {
    try {
      const file = new File(directory, book.fileName);
      if (file.exists) {
        file.delete();
      }
    } catch {
      // The metadata is still removed even if a copy was already gone.
    }
  }
}
