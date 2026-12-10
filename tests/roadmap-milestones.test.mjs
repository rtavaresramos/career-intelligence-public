import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createBffHandler } from '../server/bff.mjs';
import { createRoadmapStore } from '../server/roadmap-store.mjs';
import { DemoRoadmapRepository } from '../src/adapters/demo-roadmap.ts';
import { AI_TRANSITION_MILESTONES } from '../src/domain/ai-field-guide.ts';
import { createDefaultRoadmapState } from '../src/domain/roadmap.ts';

const firstMilestone = AI_TRANSITION_MILESTONES[0];
function existingRoadmap() {
  const exampleTask = { ...firstMilestone, group: 'Personal plan', done: true, completedAt: '2026-01-03T08:00:00Z' };
  return {
    ...createDefaultRoadmapState(),
    tasks: [exampleTask, ...Array.from({ length: 205 }, (_, i) => ({
      ...exampleTask,
      id: `custom-${i}`,
      title: `Synthetic task ${i + 1}`,
      custom: true,
    }))],
    weeklyCounters: { outreachSent: 7, linkedinPosts: 2, noAiCodingSessions: 1, mockInterviews: 3 },
  };
}

function assertOnlyAppended(before, result) {
  assert.equal(result.addedCount, AI_TRANSITION_MILESTONES.length - 1);
  assert.deepEqual(result.state.tasks.slice(0, before.tasks.length), before.tasks);
  assert.deepEqual(result.state.tasks.slice(before.tasks.length), AI_TRANSITION_MILESTONES.slice(1).map(
    (milestone) => ({ ...milestone, done: false, custom: true }),
  ));
  assert.deepEqual(result.state.weeklyCounters, before.weeklyCounters);
  assert.equal(result.state.version, before.version);
}

test('Personal Roadmap reads leave storage untouched and opt-in appends against the latest state', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    const roadmap = createRoadmapStore(db);
    const handler = createBffHandler({
      repository: { roadmap }, logger: { info() {}, warn() {}, error() {} },
    });
    async function request(method, payload) {
      const request = Object.assign(Readable.from(payload ? [Buffer.from(JSON.stringify(payload))] : []), {
        method, url: '/api/roadmap', headers: { host: '127.0.0.1:4190' },
      });
      const result = {};
      await handler(request, {
        writeHead(status) { result.status = status; },
        end(body) { result.body = JSON.parse(body); },
      });
      return result;
    }

    const read = await request('GET');
    assert.equal(read.status, 200);
    assert.ok(read.body.state.tasks.every((task) => !task.id.startsWith('ai-fg-')));
    assert.equal(db.prepare('SELECT count(*) AS count FROM roadmap_state').get().count, 0);

    const latest = roadmap.save(existingRoadmap());
    const payload = {
      operation: 'append-ai-transition-milestones',
      state: read.body.state,
    };
    const appended = await request('PUT', payload);
    assert.equal(appended.status, 200);
    assertOnlyAppended(latest, appended.body);
    assert.deepEqual(roadmap.read(), appended.body.state);

    assert.deepEqual((await request('PUT', payload)).body, { state: appended.body.state, addedCount: 0 });
    assert.equal((await request('PUT', { state: latest, expectedUpdatedAt: latest.updatedAt })).status, 409);
    assert.equal((await request('PUT', { state: latest })).status, 428);
    assert.deepEqual(roadmap.read(), appended.body.state);
  } finally {
    db.close();
  }
});

test('Personal Roadmap aborts the append when stored state is unreadable', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const roadmap = createRoadmapStore(db);
    db.prepare('INSERT INTO roadmap_state (id, state) VALUES (1, ?)').run('invalid-json');
    assert.throws(() => roadmap.appendMilestones());
    assert.equal(db.prepare('SELECT state FROM roadmap_state WHERE id = 1').get().state, 'invalid-json');
  } finally {
    db.close();
  }
});

test('Demo Roadmap appends against current browser storage, rejects stale saves and retains failed writes', async (t) => {
  const storage = new Map();
  let writes = 0;
  let failWrite = false;
  t.mock.method(globalThis, 'fetch', () => assert.fail('Demo must never call the BFF'));
  const previousWindow = globalThis.window;
  globalThis.window = {
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem(key, value) {
        if (failWrite) throw new Error('Storage quota exceeded');
        writes += 1;
        storage.set(key, value);
      },
    },
    navigator: { locks: { request: async (_key, operation) => operation() } },
  };
  try {
    const firstTab = new DemoRoadmapRepository();
    const secondTab = new DemoRoadmapRepository();
    const stale = await firstTab.read();
    assert.equal(writes, 0);
    const latest = await secondTab.save(existingRoadmap(), stale.updatedAt);

    failWrite = true;
    await assert.rejects(firstTab.appendAiTransitionMilestones(), /quota exceeded/);
    assert.deepEqual(await firstTab.read(), latest);
    failWrite = false;

    const appended = await firstTab.appendAiTransitionMilestones();
    assertOnlyAppended(latest, appended);
    assert.deepEqual(await secondTab.appendAiTransitionMilestones(), { state: appended.state, addedCount: 0 });
    await assert.rejects(secondTab.save(latest, latest.updatedAt), /changed in another tab/);
    assert.equal(writes, 2);
    assert.deepEqual(await new DemoRoadmapRepository().read(), appended.state);
    delete globalThis.window.navigator.locks;
    await assert.rejects(firstTab.appendAiTransitionMilestones(), /cannot safely add/);
    assert.equal(writes, 2);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
