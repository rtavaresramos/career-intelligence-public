import * as React from 'react';
import {
  Badge,
  Banner,
  buttonVariants,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SkeletonRect,
} from '@personal-platform/ui';
import type { JobApplication } from '../domain/types.ts';
import type { ProfileState } from '../domain/profile.ts';
import type { ProfileRepository } from '../domain/profile.ts';
import type { EvaluationRepository } from '../domain/grader/schema.ts';

import { JOB_STATUSES } from '../domain/types.ts';
import { statusLabel } from './status-meta.ts';

const IN_PROGRESS = new Set(['Aguardando confirmação', 'Aplicado', 'Follow-up', 'Entrevista', 'Oferta']);

export interface OverviewMetrics {
  E1: number;
  E2: number;
  E3: number;
  E4: number;
  E5: number[];
  E6: number | null;
  E7: number | null;
  E8: number | null;
}

export interface OverviewViewProps {
  applications?: JobApplication[];
  profile?: ProfileState | null;
  profileRepository?: ProfileRepository;
  evaluationRepository?: EvaluationRepository;
  evaluationCount?: number;
  loading?: boolean;
  metrics?: Partial<OverviewMetrics>;
}

function countByStatus(applications: JobApplication[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const status of JOB_STATUSES) counts[status] = 0;
  for (const application of applications) {
    if (counts[application.status] !== undefined) counts[application.status] += 1;
  }
  return counts;
}

export function OverviewView({
  applications = [],
  profile = null,
  profileRepository,
  evaluationRepository,
  evaluationCount,
  loading = false,
  metrics,
}: OverviewViewProps) {
  const [loadedProfile, setLoadedProfile] = React.useState<ProfileState | null>(profile);
  const [loadedEvaluationCount, setLoadedEvaluationCount] = React.useState<number | null>(
    typeof evaluationCount === 'number' ? evaluationCount : null,
  );

  React.useEffect(() => {
    setLoadedProfile(profile ?? null);
  }, [profile]);

  React.useEffect(() => {
    if (profileRepository && loadedProfile === null) {
      void profileRepository.read().then(setLoadedProfile).catch(() => setLoadedProfile(null));
    }
  }, [profileRepository, loadedProfile]);

  React.useEffect(() => {
    if (typeof evaluationCount === 'number') {
      setLoadedEvaluationCount(evaluationCount);
      return;
    }
    if (evaluationRepository) {
      void evaluationRepository.countAll().then(setLoadedEvaluationCount).catch(() => setLoadedEvaluationCount(null));
    }
  }, [evaluationRepository, evaluationCount]);

  const counts = React.useMemo(() => countByStatus(applications), [applications]);
  const computedE1 = React.useMemo(
    () => JOB_STATUSES.filter((status) => IN_PROGRESS.has(status)).reduce((total, status) => total + (counts[status] ?? 0), 0),
    [counts],
  );
  const computedE5 = React.useMemo(() => JOB_STATUSES.map((status) => counts[status] ?? 0), [counts]);

  const E1 = metrics?.E1 ?? computedE1;
  const E2 = metrics?.E2 ?? (counts['Para avaliar'] ?? 0);
  const E3 = metrics?.E3 ?? (counts['Aguardando confirmação'] ?? 0);
  const E4 = metrics?.E4 ?? ((counts['Entrevista'] ?? 0) + (counts['Oferta'] ?? 0));
  const E5 = metrics?.E5 ?? computedE5;
  const profileState = loadedProfile ?? profile;
  const E6 = metrics?.E6 ?? (profileState ? profileState.documents.length : null);
  const E7 = metrics?.E7 ?? (profileState ? profileState.evidence.length : null);
  const E8 = metrics?.E8 ?? loadedEvaluationCount;

  const movements = React.useMemo(
    () => applications.reduce((total, application) => total + application.statusEvents.length, 0),
    [applications],
  );
  const submitted = React.useMemo(
    () => applications.filter((application) => application.appliedAt).length,
    [applications],
  );

  const display = (value: number | null) => (value === null ? '—' : String(value));

  return (
    <main
      id="main-content"
      tabIndex={-1}
      aria-labelledby="overview-title"
      className="flex w-full min-w-0 flex-col gap-4 rounded-2xl border border-hairline bg-surface-subtle/60 p-4 outline-none sm:p-6"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h1 id="overview-title" className="text-2xl font-semibold leading-tight">Overview</h1>
      </div>

      {loading && (
        <Banner variant="info" dismissible={false}>
          Loading metrics…
        </Banner>
      )}

      <section className="flex w-full min-w-0 flex-col gap-4" aria-labelledby="overview-metrics-title">
        <h2 id="overview-metrics-title" className="font-display text-lg font-semibold leading-snug">
          Metrics
        </h2>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <Card radius="md" className="min-w-0 lg:col-span-3">
            <CardHeader className="gap-2 pb-3">
              <CardTitle className="text-base">Applications in progress</CardTitle>
              <CardDescription>Final preparation and submitted applications.</CardDescription>
            </CardHeader>
            <CardContent>
              <span className="text-3xl font-semibold tabular-nums">{display(E1)}</span>
            </CardContent>
          </Card>
          <Card radius="md" className="min-w-0">
            <CardHeader className="gap-2 pb-3">
              <CardTitle className="text-base">To review</CardTitle>
            </CardHeader>
            <CardContent>
              <span className="text-2xl font-semibold tabular-nums">{display(E2)}</span>
            </CardContent>
          </Card>
          <Card radius="md" className="min-w-0">
            <CardHeader className="gap-2 pb-3">
              <CardTitle className="text-base">Applications submitted</CardTitle>
            </CardHeader>
            <CardContent>
              <span className="text-2xl font-semibold tabular-nums">{display(submitted)}</span>
            </CardContent>
          </Card>
          <Card radius="md" className="min-w-0">
            <CardHeader className="gap-2 pb-3">
              <CardTitle className="text-base">Status changes</CardTitle>
            </CardHeader>
            <CardContent>
              <span className="text-2xl font-semibold tabular-nums">{display(movements)}</span>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <Card radius="md" className="w-full min-w-0">
            <CardHeader className="gap-2 pb-3">
              <CardTitle className="text-base">Application stages</CardTitle>
              <CardDescription className="text-pretty">Breakdown by stage.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-x-3 gap-y-4">
              {JOB_STATUSES.map((label, index) => (
                <div key={label} className="flex min-w-0 flex-col gap-2">
                  <span className="text-xs text-muted-foreground text-pretty">{statusLabel(label)}</span>
                  <span className="text-lg font-semibold tabular-nums">{display(E5[index] ?? 0)}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card radius="md" className="w-full min-w-0">
            <CardHeader className="gap-2 pb-3">
              <CardTitle className="text-base">Upcoming decisions</CardTitle>
              <CardDescription>Sorted by pending action · select to resolve</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {[
                'Awaiting confirmation → Confirm',
                'In preparation → Generate resume',
                'To review → Decide',
                'Interview or offer → View job',
              ].map((action) => (
                <div key={action} className="flex min-w-0 items-center gap-3 rounded-xl border border-hairline/60 px-3 py-2">
                  <span className="text-xs [overflow-wrap:anywhere]">{action}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card radius="md" className="w-full min-w-0">
            <CardHeader className="gap-2 pb-3">
              <CardTitle className="text-base">Recent activity</CardTitle>
              <CardDescription>Timeline of status changes for the period.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {applications.slice(0, 5).map((application) => (
                <span key={application.id} className="text-sm">
                  {application.company} · {statusLabel(application.status)}
                </span>
              ))}
              {applications.length === 0 && <span className="text-sm text-muted-foreground">No status changes in this period</span>}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Card radius="md" className="min-w-0">
              <CardHeader className="gap-2 pb-3">
                <CardTitle className="text-base">
                  <a href="#/perfil?secao=documentos" className="underline decoration-hairline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    Documents
                  </a>
                </CardTitle>
                <CardDescription>Saved documents and supporting evidence.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                <span className="text-2xl font-semibold tabular-nums">{display(E6)}</span>
                <span className="text-xs text-muted-foreground">Evidence: {display(E7)}</span>
              </CardContent>
            </Card>
            <Card radius="md" className="min-w-0">
              <CardHeader className="gap-2 pb-3">
                <CardTitle className="text-base">
                  <a href="#/" className="underline decoration-hairline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    Applications
                  </a>
                </CardTitle>
                <CardDescription>Track your jobs and application stages.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                <span className="text-2xl font-semibold tabular-nums">{display(applications.length)}</span>
              </CardContent>
            </Card>
          </div>
        </div>

        <Card radius="md" className="w-full min-w-0">
          <CardHeader className="gap-2 pb-3">
            <CardTitle className="text-base">Saved analyses</CardTitle>
            <CardDescription>Total analyses on record.</CardDescription>
          </CardHeader>
          <CardContent>
            <span className="text-2xl font-semibold tabular-nums">{display(E8)}</span>
          </CardContent>
        </Card>
      </section>
    </main>
  );
}