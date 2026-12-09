import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { loadDiscoveryAdapters } from '../server/discovery-config.mjs';

const key = 'CAREER_INTELLIGENCE_DISCOVERY';
const board = {
  id: 'lever',
  region: 'eu',
  board: 'example-board',
  company: 'Empresa sintética',
  termsUrl: 'https://example.com/terms',
  termsReviewedOn: '2026-11-27',
};
const config = (value) => ({ [key]: JSON.stringify(value) });

test('discovery is opt-in and valid startup configuration does not contact a board', async () => {
  let reads = 0;
  const readJson = async (url) => {
    reads += 1;
    assert.equal(url, 'https://api.eu.lever.co/v0/postings/example-board?mode=json&limit=100');
    return [];
  };
  assert.deepEqual(loadDiscoveryAdapters({}, readJson), []);
  assert.deepEqual(loadDiscoveryAdapters(config({ enabled: false, boards: [board] }), readJson), []);
  const [adapter] = loadDiscoveryAdapters(config({ enabled: true, boards: [board] }), readJson);
  assert.equal(adapter.id, 'lever');
  assert.equal(reads, 0);
  assert.deepEqual(await adapter.listJobs(new AbortController().signal), []);
  assert.equal(reads, 1);
});

test('invalid or partially approved configuration is rejected as a whole', () => {
  for (const candidate of [
    { [key]: '' },
    { [key]: 'sensitive-invalid-json' },
    config({ enabled: 'false' }),
    config({ enabled: true }),
    config({ enabled: true, boards: null }),
    config({ enabled: true, boards: [board, { ...board, board: 'EXAMPLE-BOARD' }] }),
    config({ enabled: true, boards: [board, { ...board, termsReviewedOn: '2026-02-30' }] }),
    config({ enabled: true, boards: [{ ...board, termsUrl: 'http://example.com/terms' }] }),
    config({ enabled: true, boards: [{ ...board, termsUrl: 'https://user:secret@example.com/' }] }),
    config({ enabled: true, boards: [{ ...board, termsReviewedOn: undefined }] }),
    config({ enabled: true, boards: [{ ...board, id: 'remotive' }] }),
    config({ enabled: false, board: [board] }),
  ]) {
    assert.throws(() => loadDiscoveryAdapters(candidate), {
      message: 'DISCOVERY_CONFIG_INVALID: revise CAREER_INTELLIGENCE_DISCOVERY antes de iniciar o BFF.',
    });
  }
});

test('standalone BFF starts without loading legacy discovery settings', { timeout: 5000 }, async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ci-assisted-import-'));
  const child = spawn(process.execPath, ['server/start-bff.mjs'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, PORT: '0', [key]: 'invalid-legacy-config', CAREER_INTELLIGENCE_DATA_DIR: dir },
  });
  const closed = once(child, 'close');
  try {
    let output = '';
    for await (const chunk of child.stdout) {
      output += chunk;
      if (output.includes('bff_started')) break;
    }
    assert.match(output, /bff_started/);
  } finally {
    child.kill();
    await closed;
    await rm(dir, { recursive: true, force: true });
  }
});
