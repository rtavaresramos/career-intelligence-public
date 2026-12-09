import { getDocument } from 'pdfjs-dist';
// Register PDF.js's message handler inside this supervised worker, with no nested worker fetch.
import 'pdfjs-dist/build/pdf.worker.mjs';
import { extractPdf } from '../domain/pdf/extract.ts';

const assets = import.meta.glob<string>([
  '../../node_modules/pdfjs-dist/cmaps/*.bcmap',
  '../../node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}',
], { eager: true, query: '?url&inline', import: 'default' });

class OfflinePdfAssets {
  async fetch({ kind, filename }: { kind: string; filename: string }) {
    const directory = kind === 'cMapUrl' ? 'cmaps' : kind === 'standardFontDataUrl' ? 'standard_fonts' : null;
    const encoded = assets[`../../node_modules/pdfjs-dist/${directory}/${filename}`];
    if (!encoded) throw new Error('PDF resource unavailable.');
    return Uint8Array.from(atob(encoded.slice(encoded.indexOf(',') + 1)), byte => byte.charCodeAt(0));
  }
}

self.onmessage = async ({ data }: MessageEvent<ArrayBuffer>) => {
  self.postMessage(await extractPdf(new Uint8Array(data), getDocument, OfflinePdfAssets));
};
