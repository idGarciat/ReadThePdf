import { Directory, File, Paths } from 'expo-file-system';

import type { Book } from '@/types/library';

/** All imported PDFs live here, inside the app's private documents directory. */
export const PDF_DIRECTORY = new Directory(Paths.document, 'pdfs');

export function ensurePdfDirectory(): void {
  PDF_DIRECTORY.create({ intermediates: true, idempotent: true });
}

export function fileForBook(book: Pick<Book, 'fileName'>): File {
  return new File(PDF_DIRECTORY, book.fileName);
}

export function bookFileExists(book: Pick<Book, 'fileName'>): boolean {
  try {
    return fileForBook(book).exists;
  } catch {
    return false;
  }
}

export function deleteBookFile(book: Pick<Book, 'fileName'>): void {
  try {
    const file = fileForBook(book);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // The metadata is still removed even if the file was already gone.
  }
}
