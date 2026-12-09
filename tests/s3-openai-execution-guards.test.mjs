import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { hashSyntheticEvalExecution, matchSyntheticApproval, OPENAI_DEFAULT_ENDPOINT } from '../server/ai-eval-approval.mjs';
import { initializeSyntheticEvalLedger, openSyntheticEvalLedger } from '../server/ai-eval-ledger.mjs';
import { MAX_EVAL_COMPLETION_TOKENS, MAX_EVAL_RESPONSE_BYTES, requestBoundedEvalJson } from '../server/ai-eval-transport.mjs';
import { invokeOpenAiStructured } from '../server/ai-openai-adapter.mjs';
import { OPENAI_EVAL_CONFIG } from '../server/ai-seg04-guards.mjs';
import { runSlice3Evaluation } from '../scripts/eval-slice-3.mjs';

const DAY = 24 * 60 * 60 * 1000;
const startedAt = Date.parse('2026-11-28T20:34:12.755Z');
const apiKey = 'synthetic-key';
const env = { AI_ASSIST_ENABLED: 'true', OPENAI_API_KEY: apiKey };

test('explicit confirmation and a key cannot activate an unapproved external run', async (t) => {
  const observedFetch = t.mock.method(globalThis, 'fetch', async () => {
    assert.fail('no external request expected');
  });
  const result = await runSlice3Evaluation({ mode: 'openai', confirmZdr: true, env });
  assert.deepEqual(result, { ok: false, mode: 'openai', errorCode: 'approval_evidence_required', callsMade: 0 });
  assert.equal(observedFetch.mock.callCount(), 0);

  const direct = await invokeOpenAiStructured({
    operation: 'gap_analysis',
    data: { untrustedJd: 'SQL required.', verifiedCvExcerpt: 'Used SQL.' },
    aiAssistEnabled: true, confirmZdr: true, apiKey, fetchImpl: globalThis.fetch,
  });
  assert.equal(direct.reason, 'approved_transport_required');
  assert.equal(observedFetch.mock.callCount(), 0);
});

test('reviewed approval binds the endpoint, retention proof, dataset, key, and the 30-day window', () => {
  const digest = (data) => createHash('sha256').update(data).digest('hex');
  const evidence = Buffer.from('synthetic proof fixture');
  const dataset = Buffer.from('approved synthetic dataset fixture');
  const record = {
    decision: 'D-027', scope: 'S3-03', dataset: 'ci-s3-pt-en-v1',
    model: OPENAI_EVAL_CONFIG.model, endpoint: OPENAI_DEFAULT_ENDPOINT, region: 'eu', retention: 'zero',
    evidenceSha256: digest(evidence), datasetSha256: digest(dataset), keySha256: digest(apiKey),
    executionSha256: hashSyntheticEvalExecution(), ledgerId: '00000000-0000-0000-0000-000000000001', validUntil: startedAt + 30 * DAY,
  };
  const request = { evidence, dataset, apiKey, executionSha256: hashSyntheticEvalExecution(), now: startedAt + DAY };
  assert.deepEqual(matchSyntheticApproval(record, request), {
    ok: true, endpoint: OPENAI_DEFAULT_ENDPOINT, validUntil: record.validUntil, ledgerId: record.ledgerId,
  });
  for (const changed of [
    { endpoint: 'https://api.example.test/v1/chat/completions' },
    { retention: 'default' }, { model: 'other' }, { validUntil: startedAt + 31 * DAY },
  ]) {
    assert.equal(matchSyntheticApproval({ ...record, ...changed }, request).ok, false);
  }
  for (const changed of [
    { evidence: Buffer.from('other proof') }, { dataset: Buffer.from('other dataset') }, { apiKey: 'wrong-key' },
    { executionSha256: digest('other execution revision') },
    { now: startedAt - 1 }, { now: startedAt + 30 * DAY },
  ]) {
    assert.equal(matchSyntheticApproval(record, { ...request, ...changed }).ok, false);
  }
});

test('durable reservations enforce US$ 4 per run and US$ 4 across processes in a trailing month', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ci-synthetic-eval-ledger-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'budget.sqlite');
  assert.throws(() => openSyntheticEvalLedger(file));
  const ledgerId = initializeSyntheticEvalLedger(file);
  assert.throws(() => openSyntheticEvalLedger(file, { expectedId: '00000000-0000-0000-0000-000000000001' }), /ledger_unavailable/);
  assert.throws(() => initializeSyntheticEvalLedger(file), { code: 'EEXIST' });
  let now = startedAt;
  const clock = () => now;
  const initial = openSyntheticEvalLedger(file, { clock });
  try {
    assert.equal(initial.getSnapshot().monthlySpentUsd, 0);
    assert.equal(initial.reserve(4.01), false);
    assert.equal(initial.reserve(1), true);
    assert.equal(initial.getSnapshot().runSpentUsd, 1);
  } finally {
    initial.close();
  }
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { openSyntheticEvalLedger } from ${JSON.stringify(new URL('../server/ai-eval-ledger.mjs', import.meta.url).href)};
    const ledger = openSyntheticEvalLedger(process.argv[1], { clock: () => Number(process.argv[2]) });
    try {
      if (ledger.getSnapshot().monthlySpentUsd !== 1 || !ledger.reserve(1)) process.exitCode = 1;
    } finally { ledger.close(); }
  `, file, String(now)], { encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr);
  const first = openSyntheticEvalLedger(file, { clock, expectedId: ledgerId });
  const second = openSyntheticEvalLedger(file, { clock });
  try {
    assert.equal(first.reserve(1.99), true);
    assert.equal(second.reserve(0.02), false);
    assert.equal(second.reserve(0.01), true);
    assert.equal(first.getSnapshot().monthlySpentUsd, 4);
    assert.equal(first.getSnapshot().alert70, true);
  } finally {
    first.close();
    second.close();
  }
  const reopened = openSyntheticEvalLedger(file, { clock });
  try {
    assert.equal(reopened.reserve(0.01), false);
    now += 30 * DAY;
    assert.equal(reopened.reserve(0.01), true);
  } finally {
    reopened.close();
  }
  chmodSync(file, 0o644);
  assert.throws(() => openSyntheticEvalLedger(file), /ledger_unavailable/);
  writeFileSync(file, 'synthetic corrupt data', { mode: 0o600 });
  chmodSync(file, 0o600);
  assert.throws(() => openSyntheticEvalLedger(file));
});

test('replacing a ledger cannot reset budget for a currently approved ledger ID', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ci-synthetic-eval-ledger-replacement-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'budget.sqlite');
  const expectedId = initializeSyntheticEvalLedger(file);
  const run = openSyntheticEvalLedger(file, { expectedId });
  try {
    assert.equal(run.reserve(0.03), true);
    renameSync(file, path.join(dir, 'budget-old.sqlite'));
    assert.notEqual(initializeSyntheticEvalLedger(file), expectedId);
    assert.throws(() => run.reserve(0.03), /ledger_unavailable/);
    assert.throws(() => openSyntheticEvalLedger(file, { expectedId }), /ledger_unavailable/);
  } finally {
    run.close();
  }
});

test('deadline includes stalled response streams and aborts without retrying', async () => {
  let calls = 0;
  let signal;
  let canceled = false;
  await assert.rejects(requestBoundedEvalJson({
    endpoint: OPENAI_DEFAULT_ENDPOINT, timeoutMs: 15, init: {},
    async fetchImpl(_url, init) {
      calls++;
      signal = init.signal;
      return new Response(new ReadableStream({ start() {}, cancel() { canceled = true; } }));
    },
  }), { code: 'timeout' });
  assert.equal(calls, 1);
  assert.equal(signal.aborted, true);
  assert.equal(canceled, true);
});

test('transport rejects over-limit streams even without a Content-Length header', async () => {
  let signal;
  await assert.rejects(requestBoundedEvalJson({
    endpoint: OPENAI_DEFAULT_ENDPOINT, timeoutMs: 100, init: {},
    async fetchImpl(_url, init) {
      signal = init.signal;
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(MAX_EVAL_RESPONSE_BYTES));
          controller.enqueue(new Uint8Array(1));
          controller.close();
        },
      }));
    },
  }), { code: 'response_too_large', statusCode: 200 });
  assert.equal(signal.aborted, true);
});

test('the adapter sends a completion limit and refuses oversized input before transport', async () => {
  const base = { operation: 'gap_analysis', aiAssistEnabled: true, confirmZdr: true, apiKey };
  let calls = 0;
  const fetchImpl = async (_url, init) => {
    calls++;
    const sent = JSON.parse(init.body);
    assert.equal(sent.max_completion_tokens, MAX_EVAL_COMPLETION_TOKENS);
    assert.equal(init.redirect, 'error');
    return new Response(JSON.stringify({
      usage: { prompt_tokens: 200, completion_tokens: MAX_EVAL_COMPLETION_TOKENS + 1 },
      choices: [{ message: { content: '{}' } }],
    }));
  };
  const tooLarge = await invokeOpenAiStructured({ ...base, data: { verifiedCvExcerpt: 'a'.repeat(20_000) }, fetchImpl });
  assert.equal(tooLarge.reason, 'request_too_large');
  assert.equal(calls, 0);
  const tooManyTokens = await invokeOpenAiStructured({ ...base, data: { untrustedJd: 'SQL required.' }, fetchImpl });
  assert.equal(tooManyTokens.reason, 'output_or_cost_limit_exceeded');
  assert.equal(calls, 1);
});

test('invalid or missing usage never masquerades as zero-cost success', async () => {
  const data = {
    requirements: [{ id: 'sql', required: true }],
    supportedClaims: [], gaps: [], clarifyingQuestions: [], abstention: false,
  };
  for (const usage of [undefined, null, { prompt_tokens: '42', completion_tokens: 1 }, { prompt_tokens: 42, completion_tokens: -1 }]) {
    const result = await invokeOpenAiStructured({
      operation: 'gap_analysis', data: { untrustedJd: 'SQL required.' }, aiAssistEnabled: true, confirmZdr: true, apiKey,
      fetchImpl: async () => new Response(JSON.stringify({
        usage, choices: [{ message: { content: JSON.stringify(data) } }],
      })),
    });
    assert.equal(result.reason, 'usage_invalid');
    assert.equal(result.telemetry.estimatedCostUsd, undefined);
  }
});
