import type { EvaluationInput, EvaluationRepository, EvaluationSnapshot } from '../domain/grader/schema.ts';

export class HttpEvaluationRepository implements EvaluationRepository {
  private async request(id: string, input?: EvaluationInput) {
    const response = await fetch(`/api/applications/${encodeURIComponent(id)}/evaluations`, {
      credentials: 'same-origin',
      method: input ? 'POST' : 'GET',
      headers: input ? { 'content-type': 'application/json' } : undefined,
      body: input ? JSON.stringify(input) : undefined,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? 'Could not access analyses.');
    return data;
  }

  async list(id: string): Promise<EvaluationSnapshot[]> {
    return (await this.request(id)).snapshots;
  }

  async add(id: string, input: EvaluationInput): Promise<EvaluationSnapshot> {
    return (await this.request(id, input)).snapshot;
  }

  async countAll(): Promise<number> {
    const response = await fetch('/api/overview', { credentials: 'same-origin', headers: { accept: 'application/json' } });
    const data = await (response.ok ? response.json() : Promise.reject(new Error('Could not access analyses.')));
    const value = data?.E8 ?? data?.metrics?.E8 ?? data?.overview?.E8;
    return typeof value === 'number' ? value : 0;
  }
}
