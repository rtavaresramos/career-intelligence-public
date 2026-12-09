import type { getDocument as openDocument } from 'pdfjs-dist';
import { PDF_LIMITS, type PdfWorkerResult } from './contract.ts';

type BinaryDataFactory = new () => {
  fetch(asset: { kind: string; filename: string }): Promise<Uint8Array>;
};

export async function extractPdf(data: Uint8Array, getDocument: typeof openDocument, BinaryDataFactory: BinaryDataFactory): Promise<PdfWorkerResult> {
  const options = {
    data,
    BinaryDataFactory,
    useWorkerFetch: false,
    useSystemFonts: false,
    disableFontFace: true,
    isEvalSupported: false,
    isOffscreenCanvasSupported: false,
    isImageDecoderSupported: false,
    useWasm: false,
    enableXfa: false,
    stopAtErrors: true,
    verbosity: 0,
  };
  const task = getDocument(options);

  try {
    const document = await task.promise;
    if (document.numPages > PDF_LIMITS.pages) return { code: 'PDF_PAGES' };

    let length = 0;
    const lines: string[] = [];
    for (let num = 1; num <= document.numPages; num++) {
      const page = await document.getPage(num);
      const reader = page.streamTextContent().getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const item of value.items) {
          if (!('str' in item)) continue;
          const delimiter = item.hasEOL ? '\n' : ' ';
          length += item.str.length;
          if (length > PDF_LIMITS.characters) return { code: 'PDF_CHARACTERS' };
          lines.push(item.str + delimiter);
          length += delimiter.length;
        }
      }
      page.cleanup();
    }
    const text = lines.join('').trim();
    return { result: { text, status: text ? 'text' : 'scanned', pages: document.numPages } };
  } catch (error) {
    return { code: error instanceof Error && error.name === 'PasswordException' ? 'PDF_PASSWORD' : 'PDF_INVALID' };
  }
}
