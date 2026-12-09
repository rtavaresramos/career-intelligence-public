import { strict as assert } from 'node:assert';
import test from 'node:test';
import { OPENAI_DEFAULT_ENDPOINT } from '../server/ai-eval-approval.mjs';
import { fetchSyntheticCompletion } from '../server/ai-eval-openai-sdk.mjs';
import { MAX_EVAL_RESPONSE_BYTES, requestBoundedEvalJson } from '../server/ai-eval-transport.mjs';
import { OPENAI_EVAL_CONFIG } from '../server/ai-seg04-guards.mjs';

const apiKey = 'synthetic-fixture-key';
const endpoint = OPENAI_DEFAULT_ENDPOINT;
const init = {
  method: 'POST',
  body: JSON.stringify({ model: OPENAI_EVAL_CONFIG.model, messages: [], store: false, tools: [] }),
  headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
};

const run = (send, timeoutMs = 1000) => requestBoundedEvalJson({
  endpoint, init, timeoutMs,
  fetchImpl: (url, options) => fetchSyntheticCompletion({ endpoint: url, init: options, apiKey, timeoutMs, send }),
});

test('SDK sends the exact approved destination, headers and body through the guarded transport', async () => {
  let calls = 0;
  const result = await run(async (url, options) => {
    calls += 1;
    assert.equal(url, endpoint);
    assert.equal(options.method, 'POST');
    assert.equal(options.body, init.body);
    assert.equal(options.redirect, 'error');
    assert.deepEqual(options.headers, init.headers);
    assert.ok(options.signal instanceof AbortSignal);
    return Response.json({ mock: true });
  });
  assert.equal(calls, 1);
  assert.deepEqual(result, { body: { mock: true }, status: 200 });

  await assert.rejects(fetchSyntheticCompletion({
    endpoint: 'https://api.openai.com/v1/chat/completions', init, apiKey, timeoutMs: 1000,
    send() { assert.fail('unapproved endpoint reached the transport'); },
  }), /unexpected_endpoint/);
});

test('SDK preserves guard errors and never retries HTTP errors', async () => {
  for (const status of [429, 500]) {
    let calls = 0;
    let canceled = false;
    const body = new ReadableStream({ cancel() { canceled = true; } });
    await assert.rejects(run(async () => {
      calls += 1;
      return new Response(body, { status });
    }), { code: 'http_error', statusCode: status });
    assert.equal(calls, 1);
    assert.equal(canceled, true);
  }

  await assert.rejects(run(async () => {
    throw Object.assign(new Error('budget_exceeded'), { code: 'budget_exceeded' });
  }), { code: 'budget_exceeded' });
});

test('SDK leaves successful response bytes and read deadline to the existing bound', async () => {
  await assert.rejects(run(async () => new Response(new Uint8Array(MAX_EVAL_RESPONSE_BYTES + 1))),
    { code: 'response_too_large' });

  let canceled = false;
  await assert.rejects(run(async () => new Response(new ReadableStream({
    cancel() { canceled = true; },
  })), 50), { code: 'timeout' });
  assert.equal(canceled, true);
});
