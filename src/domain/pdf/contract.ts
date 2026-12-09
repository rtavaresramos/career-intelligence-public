export const PDF_LIMITS = {
  bytes: 10_485_760,
  pages: 20,
  characters: 250_000,
  timeoutMs: 5_000,
};

export const PDF_ERRORS = {
  PDF_SIZE: 'Choose a PDF up to 10 MB or paste the text.',
  PDF_SIGNATURE: 'The file does not have a valid PDF signature. Choose another file or paste the text.',
  PDF_INVALID: 'Could not read the PDF. Open the file to check it is intact or paste the text.',
  PDF_PASSWORD: 'The PDF is password-protected. Upload an unlocked copy or paste the text.',
  PDF_PAGES: 'The PDF has more than 20 pages. Reduce the file or paste the relevant excerpt.',
  PDF_CHARACTERS: 'O PDF tem mais de 250.000 caracteres. Envie um trecho menor ou cole o texto.',
  PDF_TIMEOUT: 'Extraction took more than 5 seconds. Try a smaller PDF or paste the text.',
  PDF_BUSY: 'Files are already being processed. Wait and try again.',
};

export type PdfErrorCode = keyof typeof PDF_ERRORS;
export type PdfExtraction = { text: string; status: 'text' | 'scanned'; pages: number };
export type PdfWorkerResult = { result: PdfExtraction } | { code: PdfErrorCode };

export interface PdfExtractorPort {
  extract(file: File): Promise<PdfExtraction>;
}

export function pdfError(code: PdfErrorCode) {
  const status = code === 'PDF_SIZE' ? 413 : code === 'PDF_BUSY' ? 429 : code === 'PDF_TIMEOUT' ? 408 : 422;
  return Object.assign(new Error(PDF_ERRORS[code]), { code, status });
}

export function checkPdfSignature(bytes: Uint8Array) {
  if (bytes.byteLength < 5 || bytes[0] !== 37 || bytes[1] !== 80 || bytes[2] !== 68 || bytes[3] !== 70 || bytes[4] !== 45) {
    throw pdfError('PDF_SIGNATURE');
  }
}
