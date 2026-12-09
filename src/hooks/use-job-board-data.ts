import * as React from 'react';
import { type Profile } from '../domain/profile.ts';
import { isPreparationStatus } from '../domain/application-preparation.ts';
import {
  rankApplications,
  type PreferenceReason,
  type PreferenceSignal,
} from '../domain/preferences.ts';
import {
  formatShortDate,
  isJobStatus,
  JOB_STATUSES,
  matchesApplicationQuery,
  type JobApplication,
  type JobStatus,
} from '../domain/types.ts';
import { profileSalaryFloor, type ProfilePreferences } from '../domain/profile-preferences.ts';
import { STATUS_META, statusLabel } from '../components/status-meta.ts';

export interface JobBoardDataInput {
  applications: JobApplication[];
  preferenceSignals: PreferenceSignal[];
  declaredProfile?: ProfilePreferences & Partial<Pick<Profile, 'targetRole' | 'targetRoles'>>;
  query: string;
}

function formatLocationChip(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const modeMatch = trimmed.match(/\b(remote|hybrid|on[- ]?site)\b/i);
  const mode = modeMatch
    ? modeMatch[1].charAt(0).toUpperCase() + modeMatch[1].slice(1).toLowerCase()
    : null;
  const cleanedBase = trimmed
    .replace(/\((?:remote|hybrid|on[- ]?site)[^)]*\)/gi, '')
    .replace(/[·\-–|]\s*(?:remote|hybrid|on[- ]?site)\b/gi, '')
    .replace(/\bmetropolitan area\b/gi, '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  // Deduplicate repeated city names like "Berlin, Berlin, Germany"
  const uniqueParts = cleanedBase.filter(
    (part, idx) => cleanedBase.findIndex((other) => other.toLowerCase() === part.toLowerCase()) === idx,
  );
  const primary = uniqueParts[0] || trimmed;
  return mode ? `${primary} · ${mode}` : primary;
}

export function useJobBoardData({
  applications,
  preferenceSignals,
  declaredProfile,
  query,
}: JobBoardDataInput) {
  const filteredApplications = React.useMemo(
    () => applications.filter((job) => matchesApplicationQuery(job, query)),
    [applications, query],
  );
  const declaredSalary = React.useMemo(() => profileSalaryFloor(declaredProfile), [declaredProfile]);
  const rankedQueue = React.useMemo(() => {
    const toEvaluate = filteredApplications.filter((job) => job.status === 'Para avaliar');
    return rankApplications(toEvaluate, preferenceSignals, {
      declaredSalaryFloor: declaredSalary.amount,
      declaredSalaryCurrency: declaredSalary.currency,
      declaredSalaryPeriod: declaredSalary.period,
      declaredTargetRole: declaredProfile?.targetRole,
      declaredTargetRoles: declaredProfile?.targetRoles,
      declaredLocationFilter: declaredProfile?.locationFilter,
      declaredWorkPreference: declaredProfile?.workPreference,
    });
  }, [filteredApplications, preferenceSignals, declaredSalary, declaredProfile?.targetRole, declaredProfile?.targetRoles, declaredProfile?.locationFilter, declaredProfile?.workPreference]);
  const rankedById = React.useMemo(
    () => new Map(rankedQueue.map((entry) => [entry.application.id, entry])),
    [rankedQueue],
  );
  const applicationsById = React.useMemo(
    () => new Map(filteredApplications.map((job) => [job.id, job])),
    [filteredApplications],
  );
  const kanbanColumns = React.useMemo(
    () =>
      JOB_STATUSES.map((status) => {
        const jobs =
          status === 'Para avaliar'
            ? rankedQueue.map((entry) => entry.application)
            : filteredApplications.filter((job) => job.status === status);
        return {
          id: status,
          title: statusLabel(status),
          statusDot: STATUS_META[status].statusDot, stacked: true,
          cards: jobs.map((job) => {
            const ranked = rankedById.get(job.id);
            const tags: string[] = [];
            if (job.location) {
              const shortLoc = formatLocationChip(job.location);
              if (shortLoc) tags.push(shortLoc);
            }
            if (status === 'Para avaliar' && ranked?.hardExcluded) {
              tags.push('Abaixo do piso salarial');
            } else if (status === 'Para avaliar' && ranked && ranked.delta >= 4) {
              tags.push('High fit');
            } else if (status === 'Aplicado' || status === 'Follow-up') {
              tags.push(job.hiringContact?.sentAt ? 'Outreach sent' : 'Follow-up pending');
            }
            return {
              id: job.id,
              title: job.role,
              description: job.company,
              dueDate: formatShortDate(job.updatedAt),
              tags: tags.length > 0 ? tags : undefined,
            };
          }),
        };
      }),
    [filteredApplications, rankedQueue, rankedById],
  );
  const movableColumns = React.useMemo(
    () => kanbanColumns.filter((target) => !isPreparationStatus(target.id)),
    [kanbanColumns],
  );

  return {
    filteredApplications,
    declaredSalary,
    rankedQueue,
    rankedById,
    applicationsById,
    kanbanColumns,
    movableColumns,
  };
}
