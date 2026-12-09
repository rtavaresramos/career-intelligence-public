import { PDF_LIMITS, pdfError, type PdfExtraction, type PdfWorkerResult } from './contract.ts';

export function createPdfQueue() {
  let active = false;
  let waiting: (() => void) | undefined;

  function release() {
    const next = waiting;
    waiting = undefined;
    if (next) next();
    else active = false;
  }

  return async function enqueue<T>(run: () => Promise<T>): Promise<T> {
    if (waiting) throw pdfError('PDF_BUSY');
    if (active) await new Promise<void>(resolve => { waiting = resolve; });
    active = true;
    try {
      return await run();
    } finally {
      release();
    }
  };
}

interface PdfWorker {
  listen(resolve: (message: PdfWorkerResult) => void, fail: () => void): void;
  send(bytes: ArrayBuffer): void;
  terminate(): void | Promise<unknown>;
}

export async function supervisePdf(createWorker: () => PdfWorker, bytes: ArrayBuffer, timeoutMs = PDF_LIMITS.timeoutMs): Promise<PdfExtraction> {
  let worker: PdfWorker | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const message = await new Promise<PdfWorkerResult>((resolve, reject) => {
      const fail = () => reject(pdfError('PDF_INVALID'));
      timeout = setTimeout(() => reject(pdfError('PDF_TIMEOUT')), timeoutMs);
      try {
        worker = createWorker();
        worker.listen(resolve, fail);
        worker.send(bytes);
      } catch {
        fail();
      }
    });
    if ('code' in message) throw pdfError(message.code);
    return message.result;
  } finally {
    clearTimeout(timeout);
    await worker?.terminate();
  }
}
