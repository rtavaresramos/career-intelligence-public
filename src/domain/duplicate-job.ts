import type { JobApplication } from './types.ts';

const TRACKING_PARAMS = new Set([
  'trk', 'trkinfo', 'refid', 'trackingid', 'midtoken', 'midsig',
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  'gh_src', 'lever-source', 'ashby_jid', 'ref', 'source',
]);

export function normalizeJobUrl(raw?: string | null): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) {
      const pathMatch = parsed.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/i);
      const id = pathMatch?.[1] ?? parsed.searchParams.get('currentJobId');
      if (id && /^\d+$/.test(id)) return `linkedin:job:${id}`;
    }
    const cleanParams = new URLSearchParams();
    for (const [key, value] of [...parsed.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      if (!TRACKING_PARAMS.has(key.toLowerCase())) cleanParams.append(key, value);
    }
    const path = parsed.pathname.replace(/\/+$/, '').toLowerCase();
    const qs = cleanParams.toString();
    return `${host}${path}${qs ? `?${qs}` : ''}`;
  } catch {
    return trimmed.toLowerCase().replace(/\/+$/, '');
  }
}

function normalizeText(value?: string | null): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function findDuplicateJob(
  candidate: { sourceUrl?: string | null; company?: string | null; role?: string | null },
  existingJobs: ReadonlyArray<Pick<JobApplication, 'id' | 'company' | 'role' | 'sourceUrl'>>,
  excludeId?: string,
): Pick<JobApplication, 'id' | 'company' | 'role' | 'sourceUrl'> | null {
  const targetUrl = normalizeJobUrl(candidate.sourceUrl);
  const targetCompany = normalizeText(candidate.company);
  const targetRole = normalizeText(candidate.role);

  for (const job of existingJobs) {
    if (excludeId && job.id === excludeId) continue;
    if (targetUrl) {
      const existingUrl = normalizeJobUrl(job.sourceUrl);
      if (existingUrl && existingUrl === targetUrl) return job;
    }
    if (targetCompany && targetRole) {
      if (normalizeText(job.company) === targetCompany && normalizeText(job.role) === targetRole) {
        return job;
      }
    }
  }
  return null;
}
