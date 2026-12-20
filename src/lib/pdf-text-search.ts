import { withPdfDocument } from 'react-native-pdf-jsi';
import type { PdfHighlight, SearchResult } from 'react-native-pdf-jsi';

const TEXT_SCAN_PAGE_LIMIT = 12;
const SEARCH_RESULT_LIMIT = 200;

/**
 * OCR is deliberately not used: only PDFs with an embedded text layer offer
 * search. Scanned pages stay as images, as they were before this feature.
 */
export async function hasEmbeddedText(filePath: string, pageCount: number): Promise<boolean> {
  if (pageCount <= 0) {
    return false;
  }

  return withPdfDocument(filePath, async (document) => {
    const pagesToScan = Math.min(pageCount, TEXT_SCAN_PAGE_LIMIT);

    for (let page = 0; page < pagesToScan; page += 1) {
      const text = await document.extractText(page);
      if (text.trim().length > 0) {
        return true;
      }
    }

    return false;
  });
}

export async function searchDocumentText(
  filePath: string,
  term: string,
  pageCount: number
): Promise<SearchResult[]> {
  const query = term.trim();

  if (!query || pageCount <= 0) {
    return [];
  }

  const results = await withPdfDocument(filePath, (document) =>
    document.searchText(query, 0, pageCount - 1)
  );

  return results.slice(0, SEARCH_RESULT_LIMIT);
}

export function toHighlights(results: SearchResult[]): PdfHighlight[] {
  return results
    .filter(({ rect }) => rect.width > 0 && rect.height > 0)
    .map(({ page, rect }) => ({ page, rect }));
}
