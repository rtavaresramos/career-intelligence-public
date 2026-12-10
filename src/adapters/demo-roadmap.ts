import {
  appendAiTransitionMilestones,
  createDefaultRoadmapState,
  nextRoadmapTimestamp,
  type RoadmapAppendResult,
  type RoadmapRepository,
  type RoadmapState,
} from '../domain/roadmap.ts';

const STORAGE_KEY = 'ci_demo_v1:roadmap';

function readStoredRoadmap(): RoadmapState {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw === null) return { ...createDefaultRoadmapState(), updatedAt: '' };
  const state = JSON.parse(raw) as RoadmapState;
  if (!state || !Array.isArray(state.tasks)) throw new Error('Invalid saved roadmap.');
  return typeof state.updatedAt === 'string' ? state : { ...state, updatedAt: '' };
}

function withRoadmapWriteLock<T>(write: () => T): Promise<T> | T {
  const locks = window.navigator.locks;
  return locks ? locks.request(STORAGE_KEY, write) : write();
}

export class DemoRoadmapRepository implements RoadmapRepository {
  async read(): Promise<RoadmapState> {
    return readStoredRoadmap();
  }

  async save(state: RoadmapState, expectedUpdatedAt: string): Promise<RoadmapState> {
    return withRoadmapWriteLock(() => {
      const current = readStoredRoadmap();
      if (current.updatedAt !== expectedUpdatedAt) {
        throw new Error('The roadmap changed in another tab. Reload it before editing again.');
      }
      const next = { ...state, updatedAt: nextRoadmapTimestamp(current.updatedAt) };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }

  async appendAiTransitionMilestones(): Promise<RoadmapAppendResult> {
    const locks = window.navigator.locks;
    if (!locks) throw new Error('This browser cannot safely add milestones across tabs.');
    return locks.request(STORAGE_KEY, () => {
      const result = appendAiTransitionMilestones(readStoredRoadmap());
      if (result.addedCount) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(result.state));
      return result;
    });
  }
}
