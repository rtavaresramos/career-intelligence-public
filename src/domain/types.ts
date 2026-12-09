import { isPreparationStatus, type PreparationAction } from './application-preparation.ts';
import type { ExcitementRating, HrScreenPlaybook } from './hr-screen-playbook.ts';
import type { HiringContact } from './hiring-contact.ts';
import type { PreparationDraft } from './prepared-documents.ts';
import type { CreatePreferenceSignalInput, PreferenceSignal } from './preferences.ts';

export const AI_ASSIST_ENABLED = false as const;

export const JOB_STATUSES = [
  'Para avaliar',
  'Em preparo',
  'Aguardando confirmação',
  'Aplicado',
  'Follow-up',
  'Entrevista',
  'Oferta',
  'Encerrada',
  'Rejeitada',
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];
export type ApplicationMode = 'personal' | 'demo';

export interface StatusEvent {
  id: string;
  applicationId: string;
  fromStatus: JobStatus | null;
  toStatus: JobStatus;
  occurredAt: string;
  note?: string | null;
}

export interface JobApplication {
  id: string;
  company: string;
  role: string;
  jobDescription: string;
  status: JobStatus;
  location?: string;
  sourceUrl?: string;
  excitementRating?: ExcitementRating | null;
  hrScreenPlaybook?: HrScreenPlaybook | null;
  preparedDraft?: PreparationDraft | null;
  jobSummary?: string | null;
  hiringContact?: HiringContact | null;
  createdAt: string;
  updatedAt: string;
  discoveredAt?: string | null;
  downloadedAt?: string | null;
  appliedAt?: string | null;
  statusEvents: StatusEvent[];
}

export interface CreateJobInput {
  company: string;
  role: string;
  jobDescription: string;
  status?: JobStatus;
  assistedCapture?: boolean;
  location?: string;
  sourceUrl?: string;
  excitementRating?: ExcitementRating | null;
  hrScreenPlaybook?: HrScreenPlaybook | null;
  preparedDraft?: PreparationDraft | null;
  jobSummary?: string | null;
  hiringContact?: HiringContact | null;
}

export interface UpdateJobInput {
  company?: string;
  role?: string;
  jobDescription?: string;
  location?: string;
  sourceUrl?: string;
  excitementRating?: ExcitementRating | null;
  hrScreenPlaybook?: HrScreenPlaybook | null;
  preparedDraft?: PreparationDraft | null;
  jobSummary?: string | null;
  hiringContact?: HiringContact | null;
}

export interface StorageRepository {
  readonly mode: ApplicationMode;
  listApplications(query?: string): Promise<JobApplication[]>;
  getApplication(id: string): Promise<JobApplication | null>;
  createApplication(input: CreateJobInput): Promise<JobApplication>;
  updateApplication(id: string, input: UpdateJobInput): Promise<JobApplication>;
  moveApplicationStatus(
    id: string,
    toStatus: JobStatus,
    note?: string,
  ): Promise<JobApplication>;
  updatePreparation(id: string, action: PreparationAction): Promise<JobApplication>;
  deleteApplication(id: string): Promise<void>;
  listJobSourceState?(): Promise<{ preferences: Record<string, boolean>; searchableSources: string[] }>;
  searchJobSources?(): Promise<{ source: string; status: 'ok' | 'failed' | 'partial' | 'skipped'; added: number }[]>;
  listSourcePreferences(): Promise<Record<string, boolean>>;
  setSourcePreference(id: string, enabled: boolean): Promise<void>;
  listPreferenceSignals(): Promise<PreferenceSignal[]>;
  recordPreferenceSignal(input: CreatePreferenceSignalInput): Promise<PreferenceSignal>;
  removePreferenceSignal(id: string): Promise<void>;
  resetPreferenceSignals(): Promise<void>;
  resetDemo?: () => Promise<JobApplication[]>;
}

export const FIELD_LIMITS = {
  companyMax: 160,
  roleMax: 160,
  jobDescriptionMax: 50_000,
  locationMax: 120,
  sourceUrlMax: 500,
  noteMax: 500,
  queryMax: 300,
} as const;

export function isJobStatus(value: unknown): value is JobStatus {
  return (
    typeof value === 'string' &&
    (JOB_STATUSES as readonly string[]).includes(value)
  );
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

export function matchesApplicationQuery(
  application: JobApplication,
  query?: string,
): boolean {
  const normalized = normalizeSearchText(query ?? '');
  if (!normalized) return true;
  const terms = normalized.split(/\s+/).filter(Boolean);
  const haystack = normalizeSearchText(
    [
      application.company,
      application.role,
      application.jobDescription,
      application.location ?? '',
      application.status,
      application.status === 'Aplicado' ? 'Candidatura enviada' : '',
    ].join(' '),
  );
  return terms.every((term) => haystack.includes(term));
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateCreateJobInput(input: CreateJobInput, editing = false): ValidationResult {
  const errors: Record<string, string> = {};
  const company = input.company.trim();
  const role = input.role.trim();
  const jd = input.jobDescription.trim();

  if (!company) {
    errors.company = 'Enter the company name.';
  } else if (company.length > FIELD_LIMITS.companyMax) {
    errors.company = `The company name must be at most ${FIELD_LIMITS.companyMax} characters.`;
  }

  if (!role) {
    errors.role = 'Enter the job title.';
  } else if (role.length > FIELD_LIMITS.roleMax) {
    errors.role = `The job title must be at most ${FIELD_LIMITS.roleMax} characters.`;
  }

  if (!jd) {
    errors.jobDescription = 'Paste the full job description.';
  } else if (jd.length > FIELD_LIMITS.jobDescriptionMax) {
    errors.jobDescription = `The job description exceeds the ${FIELD_LIMITS.jobDescriptionMax}-character limit.`;
  }

  if (input.status !== undefined && !isJobStatus(input.status)) {
    errors.status = 'Select a valid stage.';
  } else if (!editing && input.status && !input.assistedCapture && isPreparationStatus(input.status)) {
    errors.status = 'Use the preparation workflow to record this stage.';
  }

  if (input.location && input.location.trim().length > FIELD_LIMITS.locationMax) {
    errors.location = `The location must be at most ${FIELD_LIMITS.locationMax} characters.`;
  }

  const sourceUrl = input.sourceUrl?.trim();
  if (input.assistedCapture && !sourceUrl) {
    errors.sourceUrl = 'Enter the job listing URL.';
  } else if (sourceUrl) {
    if (sourceUrl.length > FIELD_LIMITS.sourceUrlMax) {
      errors.sourceUrl = `The URL must be at most ${FIELD_LIMITS.sourceUrlMax} characters.`;
    } else if (!isSafeHttpUrl(sourceUrl)) {
      errors.sourceUrl = 'Enter a valid URL starting with http:// or https://.';
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
