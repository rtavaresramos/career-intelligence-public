import { buildLetterLayout, buildResumeLayout } from './curriculum-layout.ts';
import { preparedText, type PreparedDocument } from './prepared-documents.ts';
import { buildCurriculumPdf } from './pdf/compose-cv.ts';

export async function buildPreparedPdf(document: PreparedDocument): Promise<Uint8Array> {
  return buildCurriculumPdf(document);
}

export type DownloadFormat = 'pdf' | 'md';

export interface PreparedDownloadMeta {
  userName?: string;
  role?: string;
  company?: string;
}

function sanitizeSegment(value?: string): string {
  if (!value) return '';
  return value
    .replace(/[\u{1F1E6}-\u{1F1FF}]/gu, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/[\uFE0E\uFE0F\u200D]/gu, '')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 70);
}

export function buildPreparedFilename(
  prepared: PreparedDocument,
  format: DownloadFormat,
  meta?: PreparedDownloadMeta,
): string {
  const docLabel = prepared.kind === 'cv' ? 'Resume' : 'Cover Letter';
  const rawText = prepared.parts[0]?.text ?? '';
  const inferredName = prepared.kind === 'cv'
    ? buildResumeLayout(rawText).name
    : (buildLetterLayout(rawText).name ?? buildResumeLayout(rawText).name);
  const userName = sanitizeSegment(meta?.userName || inferredName);
  const role = sanitizeSegment(meta?.role);
  const company = sanitizeSegment(meta?.company);
  const jobSegment = role && company ? `${role} (${company})` : role || company;

  const base = [docLabel, userName, jobSegment].filter(Boolean).join(' - ');
  return `${base || (prepared.kind === 'cv' ? 'Resume' : 'Cover Letter')}.${format}`;
}

export async function startPreparedDownload(
  prepared: PreparedDocument,
  format: DownloadFormat,
  meta?: PreparedDownloadMeta,
) {
  const blob = format === 'pdf'
    ? new Blob([new Uint8Array(await buildPreparedPdf(prepared))], { type: 'application/pdf' })
    : new Blob([`# ${prepared.title}\n\n${preparedText(prepared)}\n`], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = buildPreparedFilename(prepared, format, meta);
  try {
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }
}
