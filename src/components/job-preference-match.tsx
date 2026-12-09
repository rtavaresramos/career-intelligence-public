import * as React from 'react';
import { Badge, Card, CardContent } from '@personal-platform/ui';
import { compareJobPreferences, type SemanticPositionMatch } from '../domain/job-preference-match.ts';
import { getPersonalApi } from '../domain/personal-api-registry.ts';
import type { Profile } from '../domain/profile.ts';
import type { JobApplication } from '../domain/types.ts';

const OUTCOMES = {
  match: { label: 'Match', variant: 'accent' },
  partial: { label: 'Partial', variant: 'secondary' },
  mismatch: { label: 'Mismatch', variant: 'outline' },
  unknown: { label: 'No comparable data', variant: 'outline' },
} as const;

const CRITERIA_LABELS: Record<string, string> = {
  Cargo: 'Position',
  Modalidade: 'Work mode',
  Localidade: 'Location',
  Salário: 'Salary',
};

export function readCachedSemanticPosition(jobId: string): SemanticPositionMatch | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(`ci_sem_pos_v1:${jobId}`);
    return raw ? (JSON.parse(raw) as SemanticPositionMatch) : null;
  } catch {
    return null;
  }
}

export function JobPreferenceMatchContent({ job, profile }: { job: JobApplication; profile?: Profile }) {
  const [semanticPosition, setSemanticPosition] = React.useState<SemanticPositionMatch | null>(
    () => readCachedSemanticPosition(job.id),
  );
  const [checkingAi, setCheckingAi] = React.useState(false);

  const deterministic = React.useMemo(() => compareJobPreferences(job, profile), [job, profile]);
  const deterministicPosition = deterministic.criteria.find((c) => c.label === 'Position')?.outcome;

  React.useEffect(() => {
    const cached = readCachedSemanticPosition(job.id);
    setSemanticPosition(cached);
    if (!job.id || !profile || deterministicPosition === 'match' || deterministicPosition === 'unknown') {
      setCheckingAi(false);
      return;
    }
    const api = getPersonalApi();
    if (typeof window === 'undefined' || !api) return;
    let canceled = false;
    setCheckingAi(!cached);
    api.fetchPreferenceFit(job.id)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!canceled && data?.semanticPosition) {
          setSemanticPosition(data.semanticPosition);
          try {
            window.sessionStorage.setItem(`ci_sem_pos_v1:${job.id}`, JSON.stringify(data.semanticPosition));
          } catch {
            // Ignore storage restrictions
          }
        }
      })
      .catch(() => {
        // Offline / demo mode: keep deterministic match silently
      })
      .finally(() => {
        if (!canceled) setCheckingAi(false);
      });
    return () => { canceled = true; };
  }, [job.id, job.role, job.jobDescription, profile?.targetRole, profile?.experience, profile?.skills, deterministicPosition]);

  const { percentage, compared, criteria } = React.useMemo(
    () => compareJobPreferences(job, profile, { semanticPosition }),
    [job, profile, semanticPosition],
  );

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 id="job-preference-match" className="text-sm font-semibold">Preference fit</h3>
          <p className="text-xs text-muted-foreground">
            {criteria.length === 0
              ? 'Tell us what you are looking for in your profile to compare.'
              : checkingAi
                ? 'Checking semantic role fit with local AI…'
                : `${compared} of ${criteria.length} criteria compared`}
          </p>
        </div>
        {criteria.length > 0 && (
          <p className={percentage === null ? 'text-xs text-muted-foreground' : 'text-xl font-semibold tabular-nums'}>
            {percentage === null ? 'Not enough data' : `${percentage}%`}
          </p>
        )}
      </div>
      {criteria.length > 0 && (
        <dl className="grid gap-2 text-sm">
          {criteria.map(({ label, outcome, note }) => (
            <div key={label} className="grid gap-0.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <dt>{CRITERIA_LABELS[label] ?? label}</dt>
                <dd><Badge variant={OUTCOMES[outcome].variant}>{OUTCOMES[outcome].label}</Badge></dd>
              </div>
              {note && <p className="text-xs text-muted-foreground">{note}</p>}
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export function JobPreferenceMatch({ job, profile }: { job: JobApplication; profile?: Profile }) {
  return (
    <Card aria-labelledby="job-preference-match">
      <CardContent className="pt-5">
        <JobPreferenceMatchContent job={job} profile={profile} />
      </CardContent>
    </Card>
  );
}
