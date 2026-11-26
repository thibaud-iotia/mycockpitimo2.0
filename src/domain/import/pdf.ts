// The worker is emitted as a hashed asset (renamed .js in vite.config: many hosts serve .mjs with a wrong MIME type).
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { PdfPage, PdfTextItem } from './types';

/** Subset of the pdfjs-dist module used here (lets tests inject the Node build). */
export interface PdfJsLike {
  getDocument(src: { data: Uint8Array; isEvalSupported?: boolean; verbosity?: number }): {
    promise: Promise<{
      numPages: number;
      getPage(n: number): Promise<{
        getViewport(o: { scale: number }): { width: number; height: number };
        getTextContent(): Promise<{ items: unknown[] }>;
      }>;
      destroy(): Promise<void>;
    }>;
  };
}

/**
 * Load pdfjs on demand (it weighs ~1 MB, only the import screen needs it).
 * The "legacy" build is used for older iOS Safari versions (home-screen web app).
 */
const loadPdfJs = async (): Promise<PdfJsLike> => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfjs as unknown as PdfJsLike;
};

interface RawItem {
  str?: string;
  transform?: number[];
  width?: number;
}

/** Extract positioned text from every page of a PDF. Nothing leaves the device. */
export const extractPdfPages = async (data: ArrayBuffer | Uint8Array, pdfjs?: PdfJsLike): Promise<PdfPage[]> => {
  const lib = pdfjs ?? (await loadPdfJs());
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const doc = await lib.getDocument({ data: bytes, isEvalSupported: false, verbosity: 0 }).promise;
  try {
    const pages: PdfPage[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const { width, height } = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items: PdfTextItem[] = [];
      for (const raw of content.items as RawItem[]) {
        if (!raw.str || !raw.transform) continue;
        items.push({ str: raw.str, x: raw.transform[4]!, y: height - raw.transform[5]!, w: raw.width ?? 0 });
      }
      pages.push({ width, height, items });
    }
    return pages;
  } finally {
    await doc.destroy();
  }
};
