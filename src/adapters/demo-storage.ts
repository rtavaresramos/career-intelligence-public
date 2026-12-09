import { isPreparationStatus, preparationTransition, type PreparationAction } from '../domain/application-preparation.ts';
import { findDuplicateJob } from '../domain/duplicate-job.ts';
import type { CreatePreferenceSignalInput, PreferenceSignal } from '../domain/preferences.ts';
import { createDemoSeed } from '../domain/seed.ts';
import {
  isJobStatus, matchesApplicationQuery, validateCreateJobInput,
  type CreateJobInput, type JobApplication, type JobStatus, type StorageRepository, type UpdateJobInput,
} from '../domain/types.ts';
import {
  cloneApplication, cloneList, clonePreferenceSignal, createDemoId as createId,
  getDefaultStorage, readDemoPreferenceSignals, sleepAbortable, writeDemoPreferenceSignals,
  type KeyValueStorage,
} from './demo-preferences-store.ts';

export type { KeyValueStorage };
export const DEMO_STORAGE_PREFIX = 'ci_demo_v1:';
const SOURCE_PREFERENCES_KEY = `${DEMO_STORAGE_PREFIX}source-preferences`;
const PREFERENCE_SIGNALS_KEY = `${DEMO_STORAGE_PREFIX}preference-signals`;
const APPLICATIONS_KEY = `${DEMO_STORAGE_PREFIX}applications`;

export interface DemoStorageAdapterOptions {
  storage?: KeyValueStorage | null;
  simulatedWriteDelayMs?: number;
}

export class DemoStorageAdapter implements StorageRepository {
  readonly mode = 'demo' as const;
  private readonly storage: KeyValueStorage | null;
  private readonly simulatedWriteDelayMs: number;
  private memory: JobApplication[];
  private preferenceSignals: PreferenceSignal[];
  private resetGeneration = 0;
  private abortController = new AbortController();

  constructor(options: DemoStorageAdapterOptions = {}) {
    this.storage = options.storage === undefined ? getDefaultStorage() : options.storage;
    this.simulatedWriteDelayMs = options.simulatedWriteDelayMs ?? 0;
    this.memory = this.loadInitialState();
    this.preferenceSignals = readDemoPreferenceSignals(this.storage, PREFERENCE_SIGNALS_KEY);
  }

  private loadInitialState(): JobApplication[] {
    if (!this.storage) return createDemoSeed();
    try {
      const raw = this.storage.getItem(APPLICATIONS_KEY);
      if (!raw) {
        const seed = createDemoSeed();
        this.persist(seed);
        return seed;
      }
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return cloneList(parsed as JobApplication[]);
      }
    } catch {
      // Fallback to clean synthetic seed if demo storage is corrupt
    }
    const seed = createDemoSeed();
    this.persist(seed);
    return seed;
  }

  private persist(apps: JobApplication[]): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(APPLICATIONS_KEY, JSON.stringify(apps));
    } catch {
      // Keep working in memory when browser storage quota is unavailable
    }
  }

  private clearPrefixedKeys(): void {
    if (!this.storage) return;
    const toRemove: string[] = [];
    for (let index = 0; index < this.storage.length; index += 1) {
      const key = this.storage.key(index);
      if (key && key.startsWith(DEMO_STORAGE_PREFIX)) {
        toRemove.push(key);
      }
    }
    for (const key of toRemove) {
      this.storage.removeItem(key);
    }
  }

  private async guardMutation<T>(mutator: () => T): Promise<T> {
    const generation = this.resetGeneration;
    const signal = this.abortController.signal;
    if (this.simulatedWriteDelayMs > 0) {
      await sleepAbortable(this.simulatedWriteDelayMs, signal);
    }
    if (generation !== this.resetGeneration || signal.aborted) {
      throw new Error('Operation neutralized by demo reset.');
    }
    return mutator();
  }

  async listApplications(query?: string): Promise<JobApplication[]> {
    const sorted = [...this.memory].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return cloneList(sorted.filter((app) => matchesApplicationQuery(app, query)));
  }

  async listSourcePreferences(): Promise<Record<string, boolean>> {
    return this.readSourcePreferences();
  }

  private readSourcePreferences(): Record<string, boolean> {
    const raw = this.storage?.getItem(SOURCE_PREFERENCES_KEY);
    if (!raw) return {};
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      return Object.fromEntries(Object.entries(parsed).filter(([, value]) => typeof value === 'boolean'));
    } catch {
      return {};
    }
  }

  async setSourcePreference(id: string, enabled: boolean): Promise<void> {
    await this.guardMutation(() => {
      if (!this.storage) throw new Error('The browser is preventing local storage.');
      const preferences = this.readSourcePreferences();
      this.storage.setItem(SOURCE_PREFERENCES_KEY, JSON.stringify({ ...preferences, [id]: enabled }));
    });
  }

  async listPreferenceSignals(): Promise<PreferenceSignal[]> {
    return this.preferenceSignals.map(clonePreferenceSignal);
  }

  async recordPreferenceSignal(input: CreatePreferenceSignalInput): Promise<PreferenceSignal> {
    return this.guardMutation(() => {
      const signal: PreferenceSignal = {
        id: createId('demo_pref'), applicationId: input.applicationId, decision: input.decision,
        reason: input.reason ?? null, company: input.company.trim(), role: input.role.trim(),
        features: { ...input.features, stacks: [...input.features.stacks] }, createdAt: new Date().toISOString(),
      };
      this.preferenceSignals = [signal, ...this.preferenceSignals];
      writeDemoPreferenceSignals(this.storage, PREFERENCE_SIGNALS_KEY, this.preferenceSignals);
      return clonePreferenceSignal(signal);
    });
  }

  async removePreferenceSignal(id: string): Promise<void> {
    await this.guardMutation(() => {
      this.preferenceSignals = this.preferenceSignals.filter((item) => item.id !== id);
      writeDemoPreferenceSignals(this.storage, PREFERENCE_SIGNALS_KEY, this.preferenceSignals);
    });
  }

  async resetPreferenceSignals(): Promise<void> {
    this.preferenceSignals = [];
    this.storage?.removeItem(PREFERENCE_SIGNALS_KEY);
  }

  async getApplication(id: string): Promise<JobApplication | null> {
    const found = this.memory.find((app) => app.id === id);
    return found ? cloneApplication(found) : null;
  }

  async createApplication(input: CreateJobInput): Promise<JobApplication> {
    const validation = validateCreateJobInput(input);
    if (!validation.valid) {
      const firstError = Object.values(validation.errors)[0] ?? 'Invalid job data.';
      throw new Error(firstError);
    }

    return this.guardMutation(() => {
      const duplicate = findDuplicateJob(input, this.memory);
      if (duplicate) {
        throw new Error(`This job is already on your board (${duplicate.role} at ${duplicate.company}).`);
      }
      const now = new Date().toISOString();
      const status: JobStatus = input.assistedCapture ? 'Para avaliar' : input.status ?? 'Para avaliar';
      const id = createId('demo_job');
      const created: JobApplication = {
        id,
        company: input.company.trim(),
        role: input.role.trim(),
        jobDescription: input.jobDescription.trim(),
        status,
        location: input.location?.trim() || undefined,
        sourceUrl: input.sourceUrl?.trim() || undefined,
        excitementRating: input.excitementRating ?? null,
        hrScreenPlaybook: input.hrScreenPlaybook ?? null,
        preparedDraft: input.preparedDraft ?? null,
        jobSummary: input.jobSummary ?? null,
        hiringContact: input.hiringContact ?? null,
        createdAt: now,
        updatedAt: now,
        discoveredAt: input.assistedCapture ? now : null,
        downloadedAt: null,
        appliedAt: null,
        statusEvents: [
          {
            id: createId('demo_evt'),
            applicationId: id,
            fromStatus: null,
            toStatus: status,
            occurredAt: now,
            note: input.assistedCapture ? 'Job captured manually.' : 'Job created manually.',
          },
        ],
      };
      this.memory = [created, ...this.memory];
      this.persist(this.memory);
      return cloneApplication(created);
    });
  }

  async updateApplication(id: string, input: UpdateJobInput): Promise<JobApplication> {
    const existing = this.memory.find((app) => app.id === id);
    if (!existing) throw new Error('Job not found.');

    const merged: CreateJobInput = {
      company: input.company ?? existing.company,
      role: input.role ?? existing.role,
      jobDescription: input.jobDescription ?? existing.jobDescription,
      status: existing.status,
      location: input.location !== undefined ? input.location : existing.location,
      sourceUrl: input.sourceUrl !== undefined ? input.sourceUrl : existing.sourceUrl,
    };

    const validation = validateCreateJobInput(merged, true);
    if (!validation.valid) {
      const firstError = Object.values(validation.errors)[0] ?? 'Invalid job data.';
      throw new Error(firstError);
    }

    return this.guardMutation(() => {
      const current = this.memory.find((app) => app.id === id);
      if (!current) throw new Error('Job not found.');
      const updated: JobApplication = {
        ...current,
        company: merged.company.trim(),
        role: merged.role.trim(),
        jobDescription: merged.jobDescription.trim(),
        location: merged.location?.trim() || undefined,
        sourceUrl: merged.sourceUrl?.trim() || undefined,
        excitementRating: input.excitementRating !== undefined ? input.excitementRating : current.excitementRating ?? null,
        hrScreenPlaybook: input.hrScreenPlaybook !== undefined ? input.hrScreenPlaybook : current.hrScreenPlaybook ?? null,
        preparedDraft: input.preparedDraft !== undefined ? input.preparedDraft : current.preparedDraft ?? null,
        jobSummary: input.jobSummary !== undefined ? input.jobSummary : current.jobSummary ?? null,
        hiringContact: input.hiringContact !== undefined ? input.hiringContact : current.hiringContact ?? null,
        updatedAt: new Date().toISOString(),
      };
      this.memory = this.memory.map((app) => (app.id === id ? updated : app));
      this.persist(this.memory);
      return cloneApplication(updated);
    });
  }

  async moveApplicationStatus(
    id: string,
    toStatus: JobStatus,
    note?: string,
  ): Promise<JobApplication> {
    if (!isJobStatus(toStatus)) {
      throw new Error('Invalid destination state.');
    }
    return this.guardMutation(() => {
      const current = this.memory.find((app) => app.id === id);
      if (!current) throw new Error('Job not found.');
      if (current.status === toStatus) return cloneApplication(current);
      if (isPreparationStatus(toStatus)) throw new Error('Use o fluxo de preparo para registrar esta etapa.');
      const now = new Date().toISOString();
      const event = {
        id: createId('demo_evt'),
        applicationId: id,
        fromStatus: current.status,
        toStatus,
        occurredAt: now,
        note: note?.trim() || null,
      };
      const updated: JobApplication = {
        ...current,
        status: toStatus,
        updatedAt: now,
        statusEvents: [...current.statusEvents, event],
      };
      this.memory = this.memory.map((app) => (app.id === id ? updated : app));
      this.persist(this.memory);
      return cloneApplication(updated);
    });
  }

  async updatePreparation(id: string, action: PreparationAction): Promise<JobApplication> {
    return this.guardMutation(() => {
      const current = this.memory.find(app => app.id === id);
      if (!current) throw new Error('Job not found.');
      const now = new Date().toISOString();
      const result = preparationTransition(current, action, now);
      if ('error' in result) throw new Error(result.error);
      if (!result.transition) return cloneApplication(current);
      const { status, downloadedAt, appliedAt, note } = result.transition;
      const updated: JobApplication = {
        ...current, status, downloadedAt, appliedAt, updatedAt: now,
        statusEvents: [...current.statusEvents, {
          id: createId('demo_evt'), applicationId: id, fromStatus: current.status,
          toStatus: status, occurredAt: now, note,
        }],
      };
      if (!this.storage) throw new Error('The browser is preventing local storage.');
      const applications = this.memory.map(app => app.id === id ? updated : app);
      this.storage.setItem(APPLICATIONS_KEY, JSON.stringify(applications));
      this.memory = applications;
      return cloneApplication(updated);
    });
  }

  async deleteApplication(id: string): Promise<void> {
    return this.guardMutation(() => {
      const exists = this.memory.some((app) => app.id === id);
      if (!exists) throw new Error('Job not found.');
      this.memory = this.memory.filter((app) => app.id !== id);
      this.persist(this.memory);
    });
  }

  async resetDemo(): Promise<JobApplication[]> {
    this.resetGeneration += 1;
    this.abortController.abort();
    this.abortController = new AbortController();
    this.clearPrefixedKeys();
    const freshSeed = createDemoSeed();
    this.memory = freshSeed;
    this.preferenceSignals = [];
    this.persist(this.memory);
    return cloneList(freshSeed);
  }
}
