import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadApiAnythingAdapters } from '../server/api-anything-jobs.mjs';
import { createDiscovery } from '../server/discovery.mjs';

const entry = {
  id: 'linkedin', site: 'fixture', operation: 'searchJobs',
  accessReference: 'https://example.com/authorization',
  args: { query: 'Product Manager' },
  mapping: { company: 'employer', role: 'title', url: 'link' },
};
const config = (entries) => ({
  CAREER_INTELLIGENCE_API_ANYTHING_BIN: '/fixture/api-anything',
  CAREER_INTELLIGENCE_API_ANYTHING_SOURCES: JSON.stringify(entries),
  PATH: '/usr/bin',
});

test('calls a configured read and imports normalized jobs through discovery', async () => {
  let calls = 0;
  const adapters = loadApiAnythingAdapters(config([entry, { ...entry, id: 'xing' }]), async (bin, args, options) => {
    calls++;
    assert.equal(bin, '/fixture/api-anything');
    assert.deepEqual(args, ['call', 'fixture', 'searchJobs', 'query=Product Manager', '--max-tier', '1']);
    assert.equal(options.env.PATH, '/usr/bin');
    assert.ok(options.signal);
    return { stdout: JSON.stringify({ ok: true, tier: 1, data: [
      { employer: 'Example', title: 'Product Manager', link: 'https://example.com/jobs/123' },
      { employer: 'Example', title: 'Invalid', link: 'http://example.com/jobs/124' },
    ] }) };
  });
  const discovery = createDiscovery({ adapters, repository: {
    listSourcePreferences: () => ({ xing: false }),
    createDiscoveredApplication(job, id) {
      assert.equal(id, 'linkedin');
      assert.match(job.jobDescription, /Descrição incompleta/);
      return { id: 'job-123' };
    },
  } });
  assert.deepEqual(await discovery.run(), [
    { source: 'linkedin', status: 'ok', added: 1 },
    { source: 'xing', status: 'skipped', added: 0 },
  ]);
  assert.equal(calls, 1);
});

test('rejects unconfigured access and reports unsuccessful operations', async () => {
  assert.deepEqual(loadApiAnythingAdapters({}), []);
  assert.throws(() => loadApiAnythingAdapters(config([{ ...entry, accessReference: '' }])), /JOB_SEARCH_CONFIG_INVALID/);
  const [adapter] = loadApiAnythingAdapters(config([entry]), async () => ({
    stdout: JSON.stringify({ ok: false, class: 'blocked' }),
  }));
  await assert.rejects(adapter.listJobs(new AbortController().signal), /JOB_SEARCH_INVALID_RESPONSE/);
});
