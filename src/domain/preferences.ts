import type { WorkPreference } from './profile-preferences.ts';
import {
  extractJobFeatures,
  formatFeatureLabel,
  parseDeclaredSalaryFloor,
  parseSalaryInfo,
  type JobModality,
  type JobPreferenceFeatures,
  type JobSeniority,
  type PreferenceDimension,
  type SalaryPeriod,
} from './preference-features.ts';
import { createDeclaredJobPriority } from './declared-job-priorities.ts';
import type { JobApplication } from './types.ts';

export {
  extractJobFeatures,
  formatFeatureLabel,
  parseDeclaredSalaryFloor,
  parseSalaryInfo,
  type JobModality,
  type JobPreferenceFeatures,
  type JobSeniority,
  type PreferenceDimension,
};

export const PREFERENCE_REASONS = [
  'salary_below_range',
  'stack',
  'modality',
  'seniority',
  'language_level',
  'other',
] as const;

export type PreferenceReason = (typeof PREFERENCE_REASONS)[number];
export type PreferenceDecision = 'accept' | 'reject';

export interface PreferenceSignal {
  id: string;
  applicationId: string;
  decision: PreferenceDecision;
  reason: PreferenceReason | null;
  company: string;
  role: string;
  features: JobPreferenceFeatures;
  createdAt: string;
}

export interface CreatePreferenceSignalInput {
  applicationId: string;
  decision: PreferenceDecision;
  reason?: PreferenceReason | null;
  company: string;
  role: string;
  features: JobPreferenceFeatures;
}

export interface PreferenceWeight {
  dimension: PreferenceDimension;
  value: string;
  label: string;
  acceptCount: number;
  rejectCount: number;
  weight: number;
}

export interface AppliedRankingFactor {
  dimension: PreferenceDimension;
  value: string;
  label: string;
  weight: number;
}

export interface RankedApplication {
  application: JobApplication;
  score: number;
  delta: number;
  hardExcluded: boolean;
  hardCutReason: string | null;
  appliedFactors: AppliedRankingFactor[];
}

export interface RankingOptions {
  declaredSalaryFloor?: number | null;
  declaredSalaryCurrency?: string | null;
  declaredSalaryPeriod?: SalaryPeriod | null;
  declaredTargetRole?: string;
  declaredTargetRoles?: readonly string[];
  declaredLocationFilter?: string;
  declaredWorkPreference?: WorkPreference;
}

export const PREFERENCE_REASON_LABELS: Record<PreferenceReason, string> = {
  salary_below_range: 'Salary below range',
  stack: 'Technology stack',
  modality: 'Work arrangement or location',
  seniority: 'Seniority',
  language_level: 'Language level',
  other: 'Other reason',
};

export const DIMENSION_LABELS: Record<PreferenceDimension, string> = {
  stack: 'Technology stack',
  modality: 'Work arrangement',
  seniority: 'Seniority',
};

const BASE_SCORE = 50;
const MIN_SOFT_SCORE = 5;
const MAX_SOFT_SCORE = 100;
const MAX_PENALTY_PER_ITEM = 18;
const MAX_BOOST_PER_ITEM = 12;

export function isPreferenceReason(value: unknown): value is PreferenceReason {
  return typeof value === 'string' && (PREFERENCE_REASONS as readonly string[]).includes(value);
}

export function isPreferenceDecision(value: unknown): value is PreferenceDecision {
  return value === 'accept' || value === 'reject';
}

function gradualScore(effectiveAccepts: number, effectiveRejects: number): number {
  const net = effectiveAccepts - effectiveRejects;
  if (Math.abs(net) < 0.01) return 0;
  if (net > 0) {
    return Math.round(MAX_BOOST_PER_ITEM * (1 - Math.exp(-0.35 * net)));
  }
  return -Math.round(MAX_PENALTY_PER_ITEM * (1 - Math.exp(-0.28 * Math.abs(net))));
}

function dimensionStrength(
  decision: PreferenceDecision,
  reason: PreferenceReason | null,
  dimension: PreferenceDimension,
): number {
  if (decision === 'accept') return 0.8;
  if (!reason || reason === 'other') return 0.5;
  if (reason === 'salary_below_range') return 0.15;
  return reason === dimension ? 1.0 : 0.2;
}

export function summarizePreferences(signals: readonly PreferenceSignal[]): PreferenceWeight[] {
  const buckets = new Map<
    string,
    {
      dimension: PreferenceDimension;
      value: string;
      acceptCount: number;
      rejectCount: number;
      effectiveAccepts: number;
      effectiveRejects: number;
    }
  >();

  const touch = (
    dimension: PreferenceDimension,
    value: string,
    decision: PreferenceDecision,
    reason: PreferenceReason | null,
  ) => {
    const key = `${dimension}:${value}`;
    const entry = buckets.get(key) ?? {
      dimension,
      value,
      acceptCount: 0,
      rejectCount: 0,
      effectiveAccepts: 0,
      effectiveRejects: 0,
    };
    const strength = dimensionStrength(decision, reason, dimension);
    if (decision === 'accept') {
      entry.acceptCount += 1;
      entry.effectiveAccepts += strength;
    } else {
      entry.rejectCount += 1;
      entry.effectiveRejects += strength;
    }
    buckets.set(key, entry);
  };

  for (const signal of signals) {
    for (const stack of signal.features.stacks) {
      touch('stack', stack, signal.decision, signal.reason);
    }
    if (signal.features.modality) {
      touch('modality', signal.features.modality, signal.decision, signal.reason);
    }
    if (signal.features.seniority) {
      touch('seniority', signal.features.seniority, signal.decision, signal.reason);
    }
  }

  return [...buckets.values()]
    .map((entry) => ({
      dimension: entry.dimension,
      value: entry.value,
      label: formatFeatureLabel(entry.dimension, entry.value),
      acceptCount: entry.acceptCount,
      rejectCount: entry.rejectCount,
      weight: gradualScore(entry.effectiveAccepts, entry.effectiveRejects),
    }))
    .filter((item) => item.weight !== 0)
    .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight) || a.label.localeCompare(b.label, 'pt-BR'));
}

export function rankApplications(
  applications: readonly JobApplication[],
  signals: readonly PreferenceSignal[],
  options: RankingOptions = {},
): RankedApplication[] {
  const weights = summarizePreferences(signals);
  const weightMap = new Map(weights.map((item) => [`${item.dimension}:${item.value}`, item]));
  const declaredPriority = createDeclaredJobPriority(options.declaredTargetRoles ?? options.declaredTargetRole ?? '', options.declaredLocationFilter ?? '', options.declaredWorkPreference);
  const floor = options.declaredSalaryFloor ?? null;
  const floorCurrency = options.declaredSalaryCurrency ?? null;

  const ranked = applications.map((application) => {
    const features = extractJobFeatures(application);
    const comparableSalary = features.salaryMax ?? features.salaryMin;
    const currencyCompatible =
      floorCurrency && floorCurrency === features.salaryCurrency;
    const periodCompatible = options.declaredSalaryPeriod && options.declaredSalaryPeriod === features.salaryPeriod;

    if (floor !== null && comparableSalary !== null && currencyCompatible && periodCompatible && comparableSalary < floor) {
      return {
        application,
        score: 0,
        delta: -BASE_SCORE,
        hardExcluded: true,
        hardCutReason: 'Salary below the declared floor.',
        appliedFactors: [],
      };
    }

    const appliedFactors: AppliedRankingFactor[] = [];
    for (const stack of features.stacks) {
      const hit = weightMap.get(`stack:${stack}`);
      if (hit) appliedFactors.push({ dimension: 'stack', value: stack, label: hit.label, weight: hit.weight });
    }
    if (features.modality) {
      const hit = weightMap.get(`modality:${features.modality}`);
      if (hit) appliedFactors.push({ dimension: 'modality', value: features.modality, label: hit.label, weight: hit.weight });
    }
    if (features.seniority) {
      const hit = weightMap.get(`seniority:${features.seniority}`);
      if (hit) appliedFactors.push({ dimension: 'seniority', value: features.seniority, label: hit.label, weight: hit.weight });
    }

    const rawDelta = appliedFactors.reduce((sum, factor) => sum + factor.weight, declaredPriority(application));
    const score = Math.max(MIN_SOFT_SCORE, Math.min(MAX_SOFT_SCORE, BASE_SCORE + rawDelta));

    return {
      application,
      score,
      delta: score - BASE_SCORE,
      hardExcluded: false,
      hardCutReason: null,
      appliedFactors: appliedFactors.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight)),
    };
  });

  return ranked.sort((a, b) => {
    if (a.hardExcluded !== b.hardExcluded) return a.hardExcluded ? 1 : -1;
    if (b.score !== a.score) return b.score - a.score;
    const byDate = b.application.updatedAt.localeCompare(a.application.updatedAt);
    if (byDate !== 0) return byDate;
    return a.application.id.localeCompare(b.application.id);
  });
}

export function buildPreferenceSignalInput(
  job: JobApplication,
  decision: PreferenceDecision,
  reason: PreferenceReason | null = null,
): CreatePreferenceSignalInput {
  return {
    applicationId: job.id,
    decision,
    reason,
    company: job.company,
    role: job.role,
    features: extractJobFeatures(job),
  };
}
