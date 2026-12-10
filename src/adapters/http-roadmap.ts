import { personalApiClient } from './personal-api-client.ts';
import type { RoadmapAppendResult, RoadmapRepository, RoadmapState } from '../domain/roadmap.ts';

export class HttpRoadmapRepository implements RoadmapRepository {
  async read(): Promise<RoadmapState> {
    const response = await fetch('/api/roadmap', { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error('Could not load roadmap.');
    const payload = (await response.json()) as { state: RoadmapState };
    return payload.state;
  }

  async save(state: RoadmapState, expectedUpdatedAt: string): Promise<RoadmapState> {
    const response = await fetch('/api/roadmap', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ state, expectedUpdatedAt }),
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      throw new Error(payload?.error || 'Could not save roadmap.');
    }
    const payload = (await response.json()) as { state: RoadmapState };
    return payload.state;
  }

  async appendAiTransitionMilestones(): Promise<RoadmapAppendResult> {
    const response = await personalApiClient.appendAiTransitionMilestones();
    if (!response.ok) throw new Error('Could not add AI transition milestones.');
    return response.json();
  }
}
