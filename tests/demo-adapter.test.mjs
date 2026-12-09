import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEMO_STORAGE_PREFIX, DemoStorageAdapter } from '../src/adapters/demo-storage.ts';
import { createDemoSeed } from '../src/domain/seed.ts';

function createMemoryStorage() {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key(index) {
      return [...map.keys()][index] ?? null;
    },
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

describe('DemoStorageAdapter (SEG-03)', () => {
  it('supports CRUD, search, reload persistence, isolated prefix and idempotent reset < 200ms', async () => {
    const storage = createMemoryStorage();
    storage.setItem('personal_sentinel_v1', 'DO_NOT_TOUCH');

    const adapter = new DemoStorageAdapter({ storage });
    const seed = createDemoSeed();
    const initial = await adapter.listApplications();
    assert.equal(initial.length, seed.length);
    assert.equal(adapter.mode, 'demo');

    // Create + edit + status move + search
    const created = await adapter.createApplication({
      company: 'Aether Synthetic Co',
      role: 'Staff QA Engineer',
      jobDescription: 'Validate Playwright regressions and WCAG 2.2 AA compliance.',
    });
    const updated = await adapter.updateApplication(created.id, {
      location: 'Remoto · EU',
    });
    const moved = await adapter.moveApplicationStatus(updated.id, 'Entrevista', 'Agendada');
    assert.equal(moved.status, 'Entrevista');
    assert.equal(moved.statusEvents.length, 2);

    const searchHits = await adapter.listApplications('aether playwright');
    assert.equal(searchHits.length, 1);
    assert.equal(searchHits[0].id, created.id);

    // Reload persistence via new instance sharing the same storage
    const reloadedAdapter = new DemoStorageAdapter({ storage });
    const reloadedItem = await reloadedAdapter.getApplication(created.id);
    assert.ok(reloadedItem);
    assert.equal(reloadedItem.status, 'Entrevista');
    assert.ok(storage.getItem(`${DEMO_STORAGE_PREFIX}applications`));

    // Reset #1 (< 200 ms) restores exact seed and leaves non-demo keys intact
    const start1 = performance.now();
    const reset1 = await reloadedAdapter.resetDemo();
    const elapsed1 = performance.now() - start1;
    assert.ok(elapsed1 < 200, `Reset #1 took ${elapsed1}ms (limit < 200ms)`);
    assert.deepEqual(reset1, seed);
    assert.equal(storage.getItem('personal_sentinel_v1'), 'DO_NOT_TOUCH');

    // Mutate again, then Reset #2 (< 200 ms) must be idempotent
    await reloadedAdapter.deleteApplication(seed[0].id);
    assert.equal((await reloadedAdapter.listApplications()).length, seed.length - 1);

    const start2 = performance.now();
    const reset2 = await reloadedAdapter.resetDemo();
    const elapsed2 = performance.now() - start2;
    assert.ok(elapsed2 < 200, `Reset #2 took ${elapsed2}ms (limit < 200ms)`);
    assert.deepEqual(reset2, seed);
    assert.deepEqual(reset2, reset1);
  });

  it('persists source choices and assisted capture until the Demo reset', async () => {
    const storage = createMemoryStorage();
    const adapter = new DemoStorageAdapter({ storage });
    const draft = {
      company: 'Fonte sintética',
      role: 'Vaga sintética',
      jobDescription: 'Descrição sintética.',
      assistedCapture: true,
    };
    assert.deepEqual(await adapter.listSourcePreferences(), {});
    await adapter.setSourcePreference('linkedin', false);
    await adapter.setSourcePreference('ashby', false);
    await assert.rejects(adapter.createApplication(draft), /job listing URL/i);
    const created = await adapter.createApplication({
      ...draft,
      sourceUrl: 'https://jobs.example.test/synthetic',
      status: 'Entrevista',
    });

    const reloaded = new DemoStorageAdapter({ storage });
    assert.deepEqual(await reloaded.listSourcePreferences(), { linkedin: false, ashby: false });
    const job = await reloaded.getApplication(created.id);
    assert.equal(job.status, 'Para avaliar');
    assert.equal(job.discoveredAt, job.statusEvents[0].occurredAt);
    await reloaded.resetDemo();
    assert.deepEqual(await reloaded.listSourcePreferences(), {});
    assert.equal(await reloaded.getApplication(created.id), null);
  });

  it('neutralizes in-flight async mutations when resetDemo is triggered', async () => {
    const storage = createMemoryStorage();
    const adapter = new DemoStorageAdapter({ storage, simulatedWriteDelayMs: 40 });
    const seed = createDemoSeed();

    // Start two async mutations that are still in flight when resetDemo runs
    const inFlightCreate = adapter.createApplication({
      company: 'Stale Mutation Inc',
      role: 'Ghost Role',
      jobDescription: 'This write must be neutralized by resetDemo.',
    });
    const inFlightMove = adapter.moveApplicationStatus(seed[0].id, 'Oferta');

    // Trigger reset immediately while mutations are pending
    const resetResult = await adapter.resetDemo();

    await assert.rejects(inFlightCreate, /demo reset/i);
    await assert.rejects(inFlightMove, /demo reset/i);

    // Wait past simulatedWriteDelayMs to ensure no late write lands
    await new Promise((resolve) => setTimeout(resolve, 60));

    const finalState = await adapter.listApplications();
    const sortById = (items) => [...items].sort((a, b) => a.id.localeCompare(b.id));
    assert.deepEqual(sortById(finalState), sortById(seed));
    assert.deepEqual(sortById(resetResult), sortById(seed));
  });
});
