import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDiscovery } from '../server/discovery.mjs';
import { loadTechmapAdapters } from '../server/techmap-jobs.mjs';

test('queries each enabled portal and imports only matching current postings', async () => {
  const calls = [];
  const saved = [];
  const adapters = loadTechmapAdapters({
    CAREER_INTELLIGENCE_TECHMAP_KEY: 'fixture',
    CAREER_INTELLIGENCE_TECHMAP_TITLE: 'Fallback role',
    CAREER_INTELLIGENCE_TECHMAP_CITY: 'Berlin',
  }, async (target, signal) => {
    const url = new URL(target);
    const portal = url.searchParams.get('portal');
    calls.push(portal);
    assert.equal(url.host, 'daily-international-job-postings.p.rapidapi.com');
    assert.equal(url.searchParams.get('title'), 'Product Manager');
    assert.equal(url.searchParams.get('city'), 'Berlin');
    assert.equal(url.searchParams.get('countryCode'), 'de');
    assert.equal(url.searchParams.get('dateCreatedMin'), '2026-11-24');
    assert.equal(url.searchParams.get('dateCreatedMax'), '2026-11-30');
    assert.equal(target.includes('fixture'), false);
    assert.ok(signal);
    const posting = {
      portal, city: 'Berlin', countryCode: 'de',
      jsonLD: {
        title: 'Product Manager',
        hiringOrganization: { name: 'Example' },
        description: '<p>Define strategy.</p><script>discard me</script>',
        url: 'https://example.com/job/1?utm_source=feed&id=2',
        validThrough: '2026-12-15',
      },
    };
    return { result: [posting, { ...posting, portal: 'indeed' },
      { ...posting, jsonLD: { ...posting.jsonLD, validThrough: '2026-11-01' } }] };
  }, () => Date.parse('2026-11-30T12:00:00Z'));
  const discovery = createDiscovery({
    adapters,
    repository: {
      listSourcePreferences: () => ({ xing: false }),
      createDiscoveredApplication(job, source) { saved.push([source, job]); return true; },
    },
  });
  const results = await discovery.run({ targetRole: 'Product Manager' });
  assert.deepEqual(calls, ['linkedin', 'stepstone', 'wellfound']);
  assert.deepEqual(results.map(({ added }) => added), [1, 0, 1, 1]);
  assert.equal(saved.length, 3);
  assert.equal(saved[0][1].jobDescription, 'Define strategy.');
  assert.equal(saved[0][1].sourceUrl, 'https://example.com/job/1?id=2');
});

test('stays disabled without a key and rejects incomplete configuration', () => {
  assert.deepEqual(loadTechmapAdapters({}), []);
  assert.throws(() => loadTechmapAdapters({ CAREER_INTELLIGENCE_TECHMAP_KEY: 'fixture', CAREER_INTELLIGENCE_TECHMAP_COUNTRY: 'Germany' }), /TECHMAP_CONFIG_INVALID/);
});
