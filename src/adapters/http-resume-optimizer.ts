import type { PreparationDraft } from '../domain/prepared-documents.ts';

export async function optimizeJobResume(id: string): Promise<PreparationDraft | null> {
  const unavailable = 'Could not optimize the resume. Check that the local server is open and try again.';
  const response = await fetch(`/api/applications/${encodeURIComponent(id)}/resume-optimization`, {
    method: 'POST',
    credentials: 'same-origin',
  }).catch(() => { throw new Error(unavailable); });
  const payload = await response.json().catch(() => null) as { draft?: PreparationDraft | null; error?: string } | null;
  if (!response.ok || payload?.draft === undefined) throw new Error(payload?.error ?? unavailable);
  return payload.draft;
}
