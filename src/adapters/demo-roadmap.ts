import { createDefaultRoadmapState, type RoadmapRepository, type RoadmapState } from '../domain/roadmap.ts';

const STORAGE_KEY = 'ci_demo_v1:roadmap';

export class DemoRoadmapRepository implements RoadmapRepository {
  private memory: RoadmapState | null = null;

  async read(): Promise<RoadmapState> {
    if (this.memory) return this.memory;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as RoadmapState;
        if (parsed && Array.isArray(parsed.tasks)) {
          this.memory = parsed;
          return parsed;
        }
      }
    } catch {
      // Fallback to in-memory state
    }
    const defaults = createDefaultRoadmapState();
    this.memory = defaults;
    return defaults;
  }

  async save(state: RoadmapState): Promise<RoadmapState> {
    const next: RoadmapState = { ...state, updatedAt: new Date().toISOString() };
    this.memory = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota/storage errors in restricted browsers
    }
    return next;
  }
}
