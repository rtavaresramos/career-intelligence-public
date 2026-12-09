import { createDefaultRoadmapState } from '../src/domain/roadmap.ts';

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
    if (!row) return createDefaultRoadmapState();
    try {
      const parsed = JSON.parse(row.state);
      if (parsed && Array.isArray(parsed.tasks)) return parsed;
    } catch {
      // Fallback to default state if corrupted
    }
    return createDefaultRoadmapState();
  }

  function save(nextState) {
    if (!nextState || !Array.isArray(nextState.tasks)) {
      const error = new Error('Invalid roadmap state.');
      error.status = 400;
      error.code = 'INVALID_ROADMAP_STATE';
      throw error;
    }
    const sanitized = {
      version: Number(nextState.version) || 1,
      tasks: nextState.tasks.slice(0, 200),
      weeklyCounters: {
        outreachSent: Math.max(0, Number(nextState.weeklyCounters?.outreachSent) || 0),
        linkedinPosts: Math.max(0, Number(nextState.weeklyCounters?.linkedinPosts) || 0),
        noAiCodingSessions: Math.max(0, Number(nextState.weeklyCounters?.noAiCodingSessions) || 0),
        mockInterviews: Math.max(0, Number(nextState.weeklyCounters?.mockInterviews) || 0),
      },
      updatedAt: new Date().toISOString(),
    };
    writeRow.run(JSON.stringify(sanitized));
    return sanitized;
  }

  return { read, save };
}

export async function handleRoadmapRoute(method, request, repository, readJsonBody, finish) {
  if (method === 'GET') return finish(200, 'OK', { state: repository.roadmap.read() });
  if (method === 'PUT') {
    const payload = await readJsonBody(request);
    return finish(200, 'ROADMAP_UPDATED', { state: repository.roadmap.save(payload?.state ?? payload) });
  }
  return null;
}
