export type Bookmark = {
  id: string;
  page: number;
  label: string;
  createdAt: number;
};

export type Book = {
  id: string;
  title: string;
  /** Name of the PDF copy stored inside the app's documents directory. */
  fileName: string;
  /** Whether the user explicitly saved this document to Guardados. */
  isSaved: boolean;
  size: number;
  pageCount: number | null;
  /** Last page the reader was on. Always at least 1. */
  lastPage: number;
  addedAt: number;
  lastOpenedAt: number | null;
  bookmarks: Bookmark[];
};

export type ImportOutcome = {
  imported: number;
  skipped: number;
  canceled: boolean;
};
