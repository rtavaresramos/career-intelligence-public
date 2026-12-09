import { matchesDesiredPosition } from './declared-job-priorities.ts';
import { extractJobFeatures, type JobModality } from './preference-features.ts';
import { desiredPositions, type Profile } from './profile.ts';
import { profileSalaryFloor, readLegacyWork } from './profile-preferences.ts';
import { normalizeSearchText, type JobApplication } from './types.ts';

export type PreferenceOutcome = 'match' | 'partial' | 'mismatch' | 'unknown';
export interface SemanticPositionMatch {
  outcome: 'match' | 'partial' | 'mismatch';
  similarity: number;
  matchedRole: string;
  model?: string;
}
interface Criterion {
  label: string;
  outcome: PreferenceOutcome;
  weight: number;
  note?: string;
}

const MODE_PATTERNS: ReadonlyArray<readonly [JobModality, RegExp]> = [
  ['presencial', /\b(?:presencial|on[ -]?site|in[ -]?office|vor ort)\b/],
  ['hibrido', /\b(?:hibrid[oa]|hybrid)\b/],
  ['remoto', /\b(?:remot[oa]|remote|home[ -]?office|fernarbeit)\b/],
];

function normalizeLocation(value: string): string {
  return normalizeSearchText(value)
    .replace(/\bberlim\b/g, 'berlin')
    .replace(/\b(?:alemanha|deutschland)\b/g, 'germany')
    .replace(/\bbrasil\b/g, 'brazil')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function compareJobPreferences(
  job: Pick<JobApplication, 'role' | 'location' | 'jobDescription'>,
  profile?: Profile,
  options?: { semanticPosition?: SemanticPositionMatch | null },
) {
  const criteria: Criterion[] = [];
  if (!profile) return { percentage: null, compared: 0, criteria };
  const positions = desiredPositions(profile);
  if (positions.length) {
    const exactMatch = Boolean(job.role.trim()) && matchesDesiredPosition(job.role, positions);
    const semantic = !exactMatch ? options?.semanticPosition ?? null : null;
    const outcome: PreferenceOutcome = !job.role.trim()
      ? 'unknown'
      : exactMatch
        ? 'match'
        : semantic
          ? semantic.outcome
          : 'mismatch';
    const note = semantic && semantic.outcome !== 'mismatch'
      ? `Local AI · ${Math.round(semantic.similarity * 100)}% fit to ${semantic.matchedRole}`
      : undefined;
    criteria.push({
      label: 'Position', weight: 50, outcome, ...(note ? { note } : {}),
    });
  }
  const work = profile.workPreference ?? readLegacyWork(profile.locationFilter);
  if (work.modalities.length) {
    const advertised = [job.location ?? '', job.role, job.jobDescription].map(normalizeSearchText);
    const explicit = advertised.find((text) => MODE_PATTERNS.some(([, pattern]) => pattern.test(text)));
    // Location and title provide stronger signals than general references in the description.
    const negated = explicit && /\b(?:no|not|sem|nao|kein|keine|nicht)\s+(?:fully\s+)?(?:remote|remoto|hybrid|hibrido|home[ -]?office)\b/.test(explicit);
    const modes = explicit && !negated ? MODE_PATTERNS.filter(([, pattern]) => pattern.test(explicit)) : [];
    criteria.push({
      label: 'Modalidade', weight: 20,
      outcome: !modes.length ? 'unknown' : modes.some(([mode]) => work.modalities.includes(mode)) ? 'match' : 'mismatch',
    });
  }
  if (work.location.trim()) {
    const city = normalizeLocation(work.location.split(',')[0]);
    const location = normalizeLocation(readLegacyWork(job.location ?? '').location);
    // A country or remote-only label does not establish the advertised city.
    const broadLocation = /^(?:germany|brazil|portugal|europe|europa|eu|emea|worldwide|global)$/.test(location);
    criteria.push({
      label: 'Localidade', weight: 15,
      outcome: !city || !location ? 'unknown'
        : ` ${location} `.includes(` ${city} `) ? 'match'
          : broadLocation ? 'unknown' : 'mismatch',
    });
  }
  const salary = profileSalaryFloor(profile);
  if (salary.amount !== null && salary.currency && salary.period) {
    const jobSalary = extractJobFeatures(job);
    const maximum = jobSalary.salaryMax ?? jobSalary.salaryMin;
    const minimum = jobSalary.salaryMin;
    const inferredPeriod =
      jobSalary.salaryPeriod
      ?? (salary.period === 'year' && maximum !== null && maximum >= 25_000 ? 'year' : null);
    criteria.push({
      label: 'Salary', weight: 15,
      outcome: maximum === null || jobSalary.salaryCurrency !== salary.currency || inferredPeriod !== salary.period
        ? 'unknown'
        : maximum < salary.amount ? 'mismatch'
          : minimum !== null && minimum < salary.amount ? 'partial' : 'match',
    });
  }
  const compared = criteria.filter(({ outcome }) => outcome !== 'unknown');
  const totalWeight = compared.reduce((sum, { weight }) => sum + weight, 0);
  const points = compared.reduce((sum, { weight, outcome }) =>
    sum + weight * (outcome === 'match' ? 1 : outcome === 'partial' ? 0.5 : 0), 0);
  return { percentage: totalWeight ? Math.round(100 * points / totalWeight) : null, compared: compared.length, criteria };
}
