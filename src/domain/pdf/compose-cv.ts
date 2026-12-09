import type { PDFFont } from 'pdf-lib';
import {
  buildLetterLayout, buildResumeLayout, CV_LAYOUT, resumeTextLines,
} from '../curriculum-layout.ts';
import { preparedText, type PreparedDocument } from '../prepared-documents.ts';
import { paginateCv } from './cv-pagination.ts';
import { assertSupportedCharacters } from './drawing.ts';
import { pdfTextWidth } from './font-metrics.ts';

interface Fonts { regular: PDFFont; bold: PDFFont; italic: PDFFont }

export async function buildCurriculumPdf(document: PreparedDocument): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.setTitle(document.title);
  const fonts: Fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    italic: await pdf.embedFont(StandardFonts.HelveticaOblique),
  };
  const text = preparedText(document).normalize('NFC');
  const layout = document.kind === 'cv' ? buildResumeLayout(text) : buildLetterLayout(text);
  assertSupportedCharacters(resumeTextLines(layout).join('\n'), fonts.regular);

  const { pageWidth, pageHeight, margin, ruleWidth } = CV_LAYOUT;
  const pagination = paginateCv(layout, pdfTextWidth);
  const pages = Array.from({ length: pagination.pageCount }, () => pdf.addPage([pageWidth, pageHeight]));
  const ruleColor = rgb(0.55, 0.55, 0.55);

  for (const op of pagination.ops) {
    const page = pages[op.page - 1];
    if (op.kind === 'rule') {
      page.drawLine({
        start: { x: margin, y: op.y }, end: { x: pageWidth - margin, y: op.y },
        thickness: ruleWidth, color: ruleColor,
      });
      continue;
    }
    if (op.bullet) {
      page.drawText('•', { x: margin + 2, y: op.y, size: op.size, font: fonts.regular });
    }
    page.drawText(op.text, { x: op.x, y: op.y, size: op.size, font: fonts[op.font] });
  }
  return pdf.save();
}
