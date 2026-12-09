import PdfWorker from './pdf-browser.worker.ts?worker&inline';
import { PDF_LIMITS, checkPdfSignature, pdfError, type PdfExtractorPort } from '../domain/pdf/contract.ts';
import { createPdfQueue, supervisePdf } from '../domain/pdf/supervisor.ts';

const enqueue = createPdfQueue();

export const browserPdfExtractor: PdfExtractorPort = {
  async extract(file) {
    if (file.size > PDF_LIMITS.bytes) throw pdfError('PDF_SIZE');
    checkPdfSignature(new Uint8Array(await file.slice(0, 5).arrayBuffer()));

    return enqueue(async () => {
      const bytes = await file.arrayBuffer();
      return supervisePdf(() => {
        const worker = new PdfWorker();
        return {
          listen(resolve, fail) {
            worker.onmessage = ({ data }) => {
              if (data && typeof data === 'object' && ('result' in data || 'code' in data)) resolve(data);
            };
            worker.onerror = fail;
            worker.onmessageerror = fail;
          },
          send: data => worker.postMessage(data, [data]),
          terminate: () => worker.terminate(),
        };
      }, bytes);
    });
  },
};
