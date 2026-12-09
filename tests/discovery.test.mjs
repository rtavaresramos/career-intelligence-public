import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'node:test';
import { createPublicJobSourceAdapter } from '../server/discovery-adapters.mjs';
import { createBffHandler } from '../server/bff.mjs';
import { SqliteStorageRepository } from '../server/db.mjs';
import { createDiscovery } from '../server/discovery.mjs';
import { emptyProfileState } from '../src/domain/profile.ts';
import { createAllowlistLogger } from '../server/logger.mjs';

const fixture = {
  company: 'Empresa Sintética',
  role: 'Desenvolvimento Backend',
  description: 'Vaga fictícia para validar descoberta.',
  url: 'https://jobs.example/open/1?b=2&a=1',
};

async function saveProfile(repository, discovery, logger) {
  const request = Readable.from([Buffer.from(JSON.stringify({
    type: 'save',
    profile: { ...emptyProfileState().profile, targetRole: 'Desenvolvimento Backend' },
  }))]);
  request.method = 'POST';
  request.url = '/api/profile';
  request.headers = { host: '127.0.0.1:4190' };
  const response = {
    writeHead(status) {
      assert.equal(status, 200);
    },
    end() {},
  };
  await createBffHandler({ repository, discovery, logger })(request, response);
}

test('local discovery runs after initial profile save and on schedule without duplicating saved jobs', async (t) => {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), 'ci-discovery-'));
  const repository = new SqliteStorageRepository({ dataDir });
  const logs = [];
  const logger = createAllowlistLogger((line) => logs.push(JSON.parse(line)));
  let runs = 0;
  let blockedSourceCalls = 0;
  let notifyRepeat;
  const nextDiscovery = new Promise((resolve) => { notifyRepeat = resolve; });
  const discovery = createDiscovery({
    repository,
    logger,
    timeoutMs: 10,
    adapters: [
      { id: 'lever', listJobs: async () => { throw new Error('private fixture content'); } },
      { id: 'ashby', listJobs: () => new Promise(() => {}) },
      { id: 'greenhouse', listJobs: async () => {
        runs += 1;
        if (runs === 2) notifyRepeat();
        return [
          fixture,
          { ...fixture, company: 'empresa  sintética', url: 'https://jobs.example/open/1?a=1&b=2#about' },
          { ...fixture, role: 'Vaga com HTML', description: '<p>Markup</p>' },
          { ...fixture, role: 'Vaga salva', url: 'https://jobs.example/open/2#update' },
        ];
      } },
      { id: 'linkedin', listJobs: async () => { blockedSourceCalls += 1; return []; } },
      { id: 'remotive', listJobs: async () => { blockedSourceCalls += 1; return []; } },
    ],
  });
  t.after(async () => {
    await discovery.stop();
    repository.close();
    rmSync(dataDir, { force: true, recursive: true });
  });
  repository.setSourcePreference('remotive', false);
  repository.createApplication({
    company: fixture.company,
    role: 'Vaga salva',
    jobDescription: fixture.description,
    sourceUrl: 'https://jobs.example/open/2',
  });

  await saveProfile(repository, discovery, logger);
  await discovery.stop();
  assert.equal(runs, 1);
  await saveProfile(repository, discovery, logger);
  assert.equal(runs, 1);
  const monitor = new AbortController();
  try {
    discovery.start(20);
    await Promise.race([
      nextDiscovery,
      sleep(2_000, undefined, { signal: monitor.signal }).then(() => assert.fail('scheduler did not run')),
    ]);
    await discovery.stop();
  } finally {
    monitor.abort();
  }
  assert.equal(runs, 2);
  assert.equal(blockedSourceCalls, 0);
  const jobs = repository.listApplications();
  assert.equal(jobs.length, 2);
  const discovered = jobs.find(({ role }) => role === fixture.role);
  assert.equal(discovered.status, 'Para avaliar');
  assert.ok(Date.parse(discovered.discoveredAt));
  assert.ok(logs.some(({ code }) => code === 'DISCOVERY_SOURCE_FAILED'));
  assert.ok(logs.some(({ code }) => code === 'DISCOVERY_TIMEOUT'));
  assert.ok(logs.some(({ code }) => code === 'DISCOVERY_INVALID_JOB'));
  assert.equal(JSON.stringify(logs).includes('private fixture content'), false);
});

test('disabling a source during an active run skips its results or its pending query', async (t) => {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), 'ci-discovery-concurrent-'));
  const repository = new SqliteStorageRepository({ dataDir });
  const preferenceWriter = new SqliteStorageRepository({ dataDir });
  t.after(() => {
    preferenceWriter.close();
    repository.close();
    rmSync(dataDir, { force: true, recursive: true });
  });

  let pendingCalls = 0;
  const discovery = createDiscovery({
    repository,
    adapters: [
      {
        id: 'greenhouse',
        async listJobs() {
          await Promise.resolve();
          preferenceWriter.setSourcePreference('greenhouse', false);
          preferenceWriter.setSourcePreference('lever', false);
          return [fixture];
        },
      },
      { id: 'lever', async listJobs() { pendingCalls += 1; return [fixture]; } },
      { id: 'ashby', async listJobs() { return [{ ...fixture, role: 'Fonte ativa' }]; } },
    ],
  });

  await discovery.run();
  assert.equal(pendingCalls, 0);
  assert.deepEqual(repository.listApplications().map(({ role }) => role), ['Fonte ativa']);
});

test('existing profiles trigger the first board read at startup and SQLite enforces daily attempts across restarts', async (t) => {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), 'ci-discovery-schedule-'));
  const day = 24 * 60 * 60 * 1000;
  let current = Date.parse('2026-11-28T00:00:00Z');
  let repository = new SqliteStorageRepository({ dataDir });
  t.after(() => {
    repository.close();
    rmSync(dataDir, { force: true, recursive: true });
  });

  const reads = new Map();
  function board(slug, fail = false) {
    return createPublicJobSourceAdapter({ id: 'lever', region: 'eu', board: slug, company: fixture.company }, async () => {
      reads.set(slug, (reads.get(slug) ?? 0) + 1);
      if (fail) throw new Error('entrada sintética');
      return [{ text: fixture.role, descriptionPlain: fixture.description, hostedUrl: fixture.url }];
    });
  }

  const logger = createAllowlistLogger(() => {});
  const adapters = [board('sintetico'), board('sintetico-falha', true)];
  const startThenStop = async (repo, sources = adapters) => {
    const discovery = createDiscovery({ repository: repo, adapters: sources, logger, now: () => current });
    discovery.start();
    await discovery.stop();
  };
  await startThenStop(repository);
  assert.equal(reads.size, 0);

  repository.profiles.change({
    type: 'save',
    profile: { ...emptyProfileState().profile, targetRole: 'Engenharia' },
  });
  await startThenStop(repository);
  assert.deepEqual([...reads.values()], [1, 1]);
  assert.equal(repository.listApplications().length, 1);

  repository.close();
  repository = new SqliteStorageRepository({ dataDir });
  current += day - 1;
  await startThenStop(repository);
  assert.deepEqual([...reads.values()], [1, 1]);

  current += 1;
  repository.setSourcePreference('lever', false);
  await startThenStop(repository);
  assert.deepEqual([...reads.values()], [1, 1]);
  repository.setSourcePreference('lever', true);

  const second = new SqliteStorageRepository({ dataDir });
  try {
    await Promise.all([startThenStop(repository), startThenStop(second)]);
    assert.deepEqual([...reads.values()], [2, 2]);
    await startThenStop(repository, [...adapters, board('novo-board')]);
    assert.deepEqual([...reads.values()], [2, 2, 1]);
    assert.equal(repository.listApplications().length, 1);
  } finally {
    second.close();
  }
});
