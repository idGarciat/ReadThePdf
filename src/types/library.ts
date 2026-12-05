export type Book = {
  id: string;
  title: string;
  /** Name of the PDF copy stored inside the app's documents directory. */
  fileName: string;
  size: number;
  pageCount: number | null;
  /** Last page the reader was on. Always at least 1. */
  lastPage: number;
  addedAt: number;
  lastOpenedAt: number | null;
};

export type ImportOutcome = {
  imported: number;
  skipped: number;
  canceled: boolean;
};
