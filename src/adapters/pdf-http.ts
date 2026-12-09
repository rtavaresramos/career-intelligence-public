import { PDF_ERRORS, PDF_LIMITS, checkPdfSignature, pdfError, type PdfErrorCode, type PdfExtractorPort } from '../domain/pdf/contract.ts';

export const httpPdfExtractor: PdfExtractorPort = {
  async extract(file) {
    if (file.size > PDF_LIMITS.bytes) throw pdfError('PDF_SIZE');
    checkPdfSignature(new Uint8Array(await file.slice(0, 5).arrayBuffer()));
    try {
      const response = await fetch('/api/pdf/text', {
        method: 'POST', credentials: 'same-origin', body: file,
        headers: { 'content-type': 'application/pdf' },
      });
      const data = await response.json();
      if (response.ok) return data.result;
      if (Object.hasOwn(PDF_ERRORS, data.code)) throw pdfError(data.code as PdfErrorCode);
    } catch (error) {
      if (error instanceof Error && 'code' in error && Object.hasOwn(PDF_ERRORS, String(error.code))) throw error;
    }
    throw pdfError('PDF_INVALID');
  },
};
