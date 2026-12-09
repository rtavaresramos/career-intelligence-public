import type { PDFFont } from 'pdf-lib';

export function wrapLines(text: string, maxWidth: number, width: (value: string) => number): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of text.trim().split(/\s+/u)) {
    const combined = current ? `${current} ${word}` : word;
    if (width(combined) <= maxWidth) {
      current = combined;
      continue;
    }
    if (current) lines.push(current);
    current = '';
    for (const character of word) {
      if (current && width(current + character) > maxWidth) {
        lines.push(current);
        current = '';
      }
      current += character;
    }
  }
  return [...lines, current];
}

export function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  return wrapLines(text, maxWidth, value => font.widthOfTextAtSize(value, size));
}

export function assertSupportedCharacters(text: string, font: PDFFont): void {
  const supported = new Set(font.getCharacterSet());
  if ([...text.normalize('NFC')].some(character =>
    !/\s/u.test(character) && !supported.has(character.codePointAt(0)!))) {
    throw new Error('The PDF does not support some characters in these documents. Download as Markdown to preserve all text.');
  }
}
