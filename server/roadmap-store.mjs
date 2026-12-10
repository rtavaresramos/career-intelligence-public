import { appendAiTransitionMilestones, createDefaultRoadmapState, nextRoadmapTimestamp } from '../src/domain/roadmap.ts';

export function createRoadmapStore(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS roadmap_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      state TEXT NOT NULL
    );
  `);

  const readRow = db.prepare('SELECT state FROM roadmap_state WHERE id = 1');
  const writeRow = db.prepare(`
    INSERT INTO roadmap_state (id, state) VALUES (1, ?)
    ON CONFLICT (id) DO UPDATE SET state = excluded.state
  `);

  function read() {
    const row = readRow.get();
    if (!row) return { ...createDefaultRoadmapState(), updatedAt: '' };
    const state = JSON.parse(row.state);
    if (!state || !Array.isArray(state.tasks)) throw new Error('Invalid saved roadmap.');
    return typeof state.updatedAt === 'string' ? state : { ...state, updatedAt: '' };
  }

  function transaction(operation) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = operation();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function save(nextState, expectedUpdatedAt) {
    if (!nextState || !Array.isArray(nextState.tasks)) {
      const error = new Error('Invalid roadmap state.');
      error.status = 400;
      error.code = 'INVALID_ROADMAP_STATE';
      throw error;
    }
    return transaction(() => {
      const current = read();
      if (expectedUpdatedAt !== undefined && expectedUpdatedAt !== current.updatedAt) {
        const error = new Error('The roadmap changed in another tab. Reload it before editing again.');
        error.status = 409;
        error.code = 'ROADMAP_CONFLICT';
        throw error;
      }
      const sanitized = {
        version: Number(nextState.version) || 1,
        tasks: nextState.tasks,
        weeklyCounters: {
          outreachSent: Math.max(0, Number(nextState.weeklyCounters?.outreachSent) || 0),
          linkedinPosts: Math.max(0, Number(nextState.weeklyCounters?.linkedinPosts) || 0),
          noAiCodingSessions: Math.max(0, Number(nextState.weeklyCounters?.noAiCodingSessions) || 0),
          mockInterviews: Math.max(0, Number(nextState.weeklyCounters?.mockInterviews) || 0),
        },
        updatedAt: nextRoadmapTimestamp(current.updatedAt),
      };
      writeRow.run(JSON.stringify(sanitized));
      return sanitized;
    });
  }

  function appendMilestones() {
    return transaction(() => {
      const result = appendAiTransitionMilestones(read());
      if (result.addedCount) writeRow.run(JSON.stringify(result.state));
      return result;
    });
  }

  return { read, save, appendMilestones };
}

export async function handleRoadmapRoute(method, request, repository, readJsonBody, finish) {
  if (method === 'GET') return finish(200, 'OK', { state: repository.roadmap.read() });
  if (method === 'PUT') {
    const payload = await readJsonBody(request);
    if (payload?.operation === 'append-ai-transition-milestones') {
      return finish(200, 'ROADMAP_MILESTONES_APPENDED', repository.roadmap.appendMilestones());
    }
    if (typeof payload?.expectedUpdatedAt !== 'string') {
      return finish(428, 'ROADMAP_REVISION_REQUIRED', {
        code: 'ROADMAP_REVISION_REQUIRED',
        error: 'Reload the roadmap before saving changes.',
      }, 'warn');
    }
    return finish(200, 'ROADMAP_UPDATED', {
      state: repository.roadmap.save(payload.state, payload.expectedUpdatedAt),
    });
  }
  return null;
}
