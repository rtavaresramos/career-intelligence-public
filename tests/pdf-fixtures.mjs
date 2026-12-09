import { Buffer } from 'node:buffer';

export function syntheticPdf({ box = '595 842', text = 'Synthetic TypeScript and React evidence', pages = 1, scanned = false, bytes, lines = 1 } = {}) {
  const kids = Array.from({ length: pages }, (_, i) => `${4 + 2 * i} 0 R`).join(' ');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${kids}] /Count ${pages} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const escaped = text.replace(/[()\\]/g, '\\$&');
  const rows = Array.from({ length: lines }, () => `(${escaped}) Tj 0 -5 Td`).join('\n');
  const stream = scanned ? 'q 120 0 0 30 30 720 cm BI /W 2 /H 2 /BPC 8 /CS /G /F /AHx ID 77771111> EI Q' : `BT /F1 8 Tf 30 720 Td ${rows} ET`;
  for (let i = 0; i < pages; i++) {
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${box}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + 2 * i} 0 R >>`,
      `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    );
  }
  let body = '%PDF-1.4\n';
  const offsets = ['0000000000 65535 f \n'];
  for (const [index, object] of objects.entries()) {
    offsets.push(`${String(Buffer.byteLength(body)).padStart(10, '0')} 00000 n \n`);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const suffix = `xref\n0 ${offsets.length}\n${offsets.join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n`;
  const start = bytes ? bytes - Buffer.byteLength(suffix) - 7 - String(bytes).length : Buffer.byteLength(body);
  if (bytes) body += '\n' + ' '.repeat(start - Buffer.byteLength(body) - 1);
  const pdf = body + suffix + `${start}\n%%EOF\n`;
  return Buffer.from(pdf);
}
