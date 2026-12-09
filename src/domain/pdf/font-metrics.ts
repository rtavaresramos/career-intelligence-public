import { StandardFontEmbedder } from 'pdf-lib';

// The same standard-font embedders used by pdf-lib when drawing the PDF.
// Sharing them keeps line wrapping and page breaks identical in both surfaces.
export type CvFont = 'regular' | 'bold' | 'italic';

const fontNames = {
  regular: 'Helvetica',
  bold: 'Helvetica-Bold',
  italic: 'Helvetica-Oblique',
} as const;

const embedders = Object.fromEntries(
  Object.entries(fontNames).map(([key, name]) => [
    key,
    StandardFontEmbedder.for(name as Parameters<typeof StandardFontEmbedder.for>[0]),
  ]),
) as Record<CvFont, StandardFontEmbedder>;

export function pdfTextWidth(font: CvFont, value: string, size: number): number {
  try {
    return embedders[font].widthOfTextAtSize(value, size);
  } catch {
    // The PDF rejects unsupported glyphs before drawing; the preview must not.
    return Array.from(value).reduce((width, character) => {
      try {
        return width + embedders[font].widthOfTextAtSize(character, size);
      } catch {
        return width + size / 4;
      }
    }, 0);
  }
}
