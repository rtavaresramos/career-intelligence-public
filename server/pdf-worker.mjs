import { readFile } from 'node:fs/promises';
import { parentPort } from 'node:worker_threads';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import { extractPdf } from '../src/domain/pdf/extract.ts';

const assetRoot = new URL('./', import.meta.resolve('pdfjs-dist/package.json'));

class LocalPdfAssets {
  async fetch({ kind, filename }) {
    const directory = kind === 'cMapUrl' ? 'cmaps' : kind === 'standardFontDataUrl' ? 'standard_fonts' : null;
    if (!directory || !/^[a-zA-Z0-9_.-]+\.(bcmap|pfb|ttf)$/.test(filename)) throw new Error('Recurso PDF indisponível.');
    return readFile(new URL(`${directory}/${filename}`, assetRoot));
  }
}

parentPort.once('message', async bytes => {
  parentPort.postMessage(await extractPdf(new Uint8Array(bytes), getDocument, LocalPdfAssets));
});
