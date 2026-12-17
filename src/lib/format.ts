import type { Book } from '@/types/library';

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) {
    return '0 KB';
  }

  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const decimals = unitIndex === 0 || value >= 10 ? 0 : 1;
  return `${value.toFixed(decimals).replace('.', ',')} ${units[unitIndex]}`;
}

export function formatDate(timestamp: number | null | undefined): string {
  if (!timestamp) {
    return 'Nunca';
  }

  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(timestamp));
}

export function formatDateTime(timestamp: number | null | undefined): string {
  if (!timestamp) {
    return 'Nunca';
  }

  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestamp));
}

export function stripPdfExtension(fileName: string): string {
  const title = fileName.replace(/\.pdf$/i, '').trim();
  return title.length > 0 ? title : 'Documento sin título';
}

export function createBookId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function hashString(value: string): number {
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0;
  }

  return Math.abs(hash);
}

export function readingProgress(book: Pick<Book, 'lastPage' | 'pageCount'>): number {
  if (!book.pageCount || book.pageCount <= 0) {
    return 0;
  }

  return Math.min(1, Math.max(0, book.lastPage / book.pageCount));
}

export function bookMeta(book: Pick<Book, 'pageCount' | 'size'>): string {
  const size = formatBytes(book.size);

  if (book.pageCount && book.pageCount > 0) {
    const pages = book.pageCount === 1 ? '1 página' : `${book.pageCount} páginas`;
    return `${pages}, ${size}`;
  }

  return `PDF, ${size}`;
}

export function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}
