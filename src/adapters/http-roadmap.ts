import type { RoadmapRepository, RoadmapState } from '../domain/roadmap.ts';

export class HttpRoadmapRepository implements RoadmapRepository {
  async read(): Promise<RoadmapState> {
    const response = await fetch('/api/roadmap', { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error('Could not load roadmap.');
    const payload = (await response.json()) as { state: RoadmapState };
    return payload.state;
  }

  async save(state: RoadmapState): Promise<RoadmapState> {
    const response = await fetch('/api/roadmap', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ state }),
    });
    if (!response.ok) throw new Error('Could not save roadmap.');
    const payload = (await response.json()) as { state: RoadmapState };
    return payload.state;
  }
}
