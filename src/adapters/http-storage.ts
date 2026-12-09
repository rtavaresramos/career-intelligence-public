import type { PreparationAction } from '../domain/application-preparation.ts';
import type { CreatePreferenceSignalInput, PreferenceSignal } from '../domain/preferences.ts';
import type {
  CreateJobInput,
  JobApplication,
  JobStatus,
  StorageRepository,
  UpdateJobInput,
} from '../domain/types.ts';

interface ApiErrorBody {
  error?: string;
}

async function parseJsonResponse<T>(response: Response): Promise<T> {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message =
      (payload as ApiErrorBody | null)?.error ||
      `Falha ao comunicar com o armazenamento local (HTTP ${response.status}).`;
    throw new Error(message);
  }

  return payload as T;
}

export class HttpStorageAdapter implements StorageRepository {
  readonly mode = 'personal' as const;
  private readonly basePath: string;

  constructor(basePath = '/api/applications') {
    this.basePath = basePath;
  }

  async listApplications(query?: string): Promise<JobApplication[]> {
    const params = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    const response = await fetch(`${this.basePath}${params}`, {
      method: 'GET',
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
    });
    const data = await parseJsonResponse<{ applications: JobApplication[] }>(response);
    return data.applications;
  }

  async searchJobSources() {
    const response = await fetch('/api/job-sources', { method: 'POST', credentials: 'same-origin' });
    const data = await parseJsonResponse<{ results: Awaited<ReturnType<NonNullable<StorageRepository['searchJobSources']>>> }>(response);
    return data.results;
  }

  async listSourcePreferences(): Promise<Record<string, boolean>> {
    return (await this.listJobSourceState()).preferences;
  }

  async listJobSourceState() {
    const response = await fetch('/api/job-sources', { credentials: 'same-origin' });
    const data = await parseJsonResponse<{ preferences: Record<string, boolean>; searchableSources?: string[] }>(response);
    return { preferences: data.preferences, searchableSources: data.searchableSources ?? [] };
  }

  async setSourcePreference(id: string, enabled: boolean): Promise<void> {
    const response = await fetch('/api/job-sources', {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, enabled }),
    });
    await parseJsonResponse<{ saved: boolean }>(response);
  }

  async listPreferenceSignals(): Promise<PreferenceSignal[]> {
    const response = await fetch('/api/preferences', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
    });
    const data = await parseJsonResponse<{ signals: PreferenceSignal[] }>(response);
    return data.signals;
  }

  async recordPreferenceSignal(input: CreatePreferenceSignalInput): Promise<PreferenceSignal> {
    const response = await fetch('/api/preferences', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await parseJsonResponse<{ signal: PreferenceSignal }>(response);
    return data.signal;
  }

  async removePreferenceSignal(id: string): Promise<void> {
    const response = await fetch(`/api/preferences/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
    });
    await parseJsonResponse<{ deleted: boolean }>(response);
  }

  async resetPreferenceSignals(): Promise<void> {
    const response = await fetch('/api/preferences', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
    });
    await parseJsonResponse<{ cleared: boolean }>(response);
  }

  async getApplication(id: string): Promise<JobApplication | null> {
    const response = await fetch(`${this.basePath}/${encodeURIComponent(id)}`, {
      method: 'GET',
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
    });
    if (response.status === 404) return null;
    const data = await parseJsonResponse<{ application: JobApplication }>(response);
    return data.application;
  }

  async createApplication(input: CreateJobInput): Promise<JobApplication> {
    const response = await fetch(this.basePath, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(input),
    });
    const data = await parseJsonResponse<{ application: JobApplication }>(response);
    return data.application;
  }

  async updateApplication(id: string, input: UpdateJobInput): Promise<JobApplication> {
    const response = await fetch(`${this.basePath}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(input),
    });
    const data = await parseJsonResponse<{ application: JobApplication }>(response);
    return data.application;
  }

  async moveApplicationStatus(
    id: string,
    toStatus: JobStatus,
    note?: string,
  ): Promise<JobApplication> {
    const response = await fetch(`${this.basePath}/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ toStatus, note }),
    });
    const data = await parseJsonResponse<{ application: JobApplication }>(response);
    return data.application;
  }

  async updatePreparation(id: string, action: PreparationAction): Promise<JobApplication> {
    const response = await fetch(`${this.basePath}/${encodeURIComponent(id)}/preparation`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ action }),
    });
    const data = await parseJsonResponse<{ application: JobApplication }>(response);
    return data.application;
  }

  async deleteApplication(id: string): Promise<void> {
    const response = await fetch(`${this.basePath}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
    });
    await parseJsonResponse<{ deleted: boolean }>(response);
  }
}
