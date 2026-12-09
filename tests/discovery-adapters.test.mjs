import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { createPublicJobSourceAdapter } from '../server/discovery-adapters.mjs';
import { createDiscoveryJsonClient } from '../server/discovery-http.mjs';

const jobUrl = 'https://jobs.example/synthetic';
const company = 'Empresa sintética';
const setup = { board: 'synthetic-team', company };
const signal = new AbortController().signal;
const endpoint = 'https://boards-api.greenhouse.io/v1/boards/synthetic-team/jobs?content=true';

test('official posting fixtures map only public job fields via fixed URLs', async () => {
  const fixtures = [
    ['greenhouse', 'global', endpoint, { jobs: [
      { title: 'Engenharia', absolute_url: jobUrl, location: { name: 'Remoto' }, internal_job_id: 1,
        content: '&amp;lt;p&amp;gt;Vaga &amp;amp; testes.&amp;lt;/p&amp;gt;&lt;script&gt;omitido&lt;/script&gt;' },
      { title: 'Prospect', absolute_url: jobUrl, internal_job_id: null, content: 'omitido' },
    ] }, 'Vaga & testes.'],
    ['lever', 'eu', 'https://api.eu.lever.co/v0/postings/synthetic-team?mode=json&limit=100', [
      { text: 'Engenharia', hostedUrl: jobUrl, categories: { location: 'Remoto' },
        descriptionPlain: 'Descrição sintética', description: '<script>omitido</script>' },
      { text: 'Insegura', hostedUrl: 'http://jobs.example/', descriptionPlain: 'omitido' },
    ], 'Descrição sintética'],
    ['ashby', 'global', 'https://api.ashbyhq.com/posting-api/job-board/synthetic-team', { jobs: [
      { title: 'Engenharia', jobUrl, location: 'Remoto', isListed: true,
        descriptionPlain: 'Descrição sintética', descriptionHtml: '<script>omitido</script>' },
      { title: 'Não listada', jobUrl, isListed: false, descriptionPlain: 'omitido' },
    ] }, 'Descrição sintética'],
  ];

  for (const [id, region, url, payload, description] of fixtures) {
    const source = createPublicJobSourceAdapter({ ...setup, id, region }, async (target, suppliedSignal) => {
      assert.equal(target, url);
      assert.equal(suppliedSignal, signal);
      return payload;
    });
    assert.deepEqual(await source.listJobs(signal), [{ company, role: 'Engenharia', url: jobUrl, location: 'Remoto', description }]);
  }
});

test('rejects arbitrary providers, invalid slugs and malformed or overly large payloads', async () => {
  assert.throws(() => createPublicJobSourceAdapter({ ...setup, id: 'remotive' }), /CONFIGURATION/);
  assert.throws(() => createPublicJobSourceAdapter({ ...setup, id: 'lever', board: '../private' }), /CONFIGURATION/);
  for (const payload of [{ posts: [] }, Array(501).fill({})]) {
    const source = createPublicJobSourceAdapter({ ...setup, id: 'lever' }, async () => payload);
    await assert.rejects(source.listJobs(signal), /SOURCE_RESPONSE/);
  }
});

function cannedRequest({ ips = ['8.8.8.8'], body = [Buffer.from('{"jobs":[]}')], headers = {}, statusCode = 200 } = {}) {
  let dials = 0;
  const readJson = createDiscoveryJsonClient({
    resolve(host, options, done) {
      assert.equal(host, 'boards-api.greenhouse.io');
      assert.deepEqual(options, { family: 4, all: true });
      done(null, ips.map((address) => ({ address })));
    },
    request(url, options, handler) {
      const outgoing = new EventEmitter();
      queueMicrotask(() => options.lookup(url.hostname, {}, (error, address, family) => {
        if (error) {
          outgoing.emit('error', error);
          return;
        }
        dials += 1;
        assert.equal(address, ips[0]);
        assert.equal(family, 4);
        assert.equal(options.agent, false);
        assert.equal(options.rejectUnauthorized, true);
        const response = Readable.from(body);
        response.headers = { 'content-type': 'application/json', ...headers };
        response.statusCode = statusCode;
        handler(response);
      }));
      return outgoing;
    },
  });
  return { readJson, dialCount: () => dials };
}

test('transport checks resolved addresses and rejects unsupported destinations before dialing', async () => {
  const { readJson, dialCount } = cannedRequest({ ips: ['8.8.8.8', '127.0.0.1'] });
  await assert.rejects(readJson(endpoint), /DNS_REJECTED/);
  await assert.rejects(readJson('https://jobs.example/'), /URL_REJECTED/);
  await assert.rejects(readJson(endpoint.replace('https:', 'http:')), /URL_REJECTED/);
  assert.equal(dialCount(), 0);
  for (const address of ['169.254.1.1', '10.0.0.10', '::ffff:127.0.0.1']) {
    await assert.rejects(cannedRequest({ ips: [address] }).readJson(endpoint), /DNS_REJECTED/);
  }
});

test('transport performs one bounded JSON read and stops on redirects, throttling or oversized content', async () => {
  assert.deepEqual(await cannedRequest().readJson(endpoint), { jobs: [] });
  for (const [options, error] of [
    [{ statusCode: 302, headers: { location: 'https://boards-api.greenhouse.io/redirected' } }, /HTTP_STATUS/],
    [{ statusCode: 429 }, /HTTP_STATUS/],
    [{ headers: { 'content-encoding': 'gzip' } }, /HTTP_ENCODING/],
    [{ headers: { 'content-type': 'text/html' } }, /HTTP_CONTENT_TYPE/],
    [{ headers: { 'content-length': 2_097_153 } }, /HTTP_SIZE/],
    [{ body: [Buffer.alloc(2_097_152), Buffer.alloc(1)] }, /HTTP_SIZE/],
  ]) {
    const { readJson, dialCount } = cannedRequest(options);
    await assert.rejects(readJson(endpoint), error);
    assert.equal(dialCount(), 1);
  }
});

test('transport supplies an abort signal with a deadline across connection and response', async () => {
  const keepalive = setTimeout(() => {}, 1000);
  try {
    const readJson = createDiscoveryJsonClient({
      deadlineMs: 10,
      request(_url, options) {
        const outgoing = new EventEmitter();
        options.signal.addEventListener('abort', () => outgoing.emit('error', options.signal.reason));
        return outgoing;
      },
    });
    await assert.rejects(readJson(endpoint), { name: 'TimeoutError' });
    await assert.rejects(readJson(endpoint, AbortSignal.abort()), { name: 'AbortError' });
  } finally {
    clearTimeout(keepalive);
  }
});
