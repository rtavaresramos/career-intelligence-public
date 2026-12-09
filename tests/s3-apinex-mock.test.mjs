import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import OpenAI from 'openai';
import { operationOutputSchema, responseJsonSchema } from '../server/ai-operation-output.mjs';

const baseURL = 'https://api.apinex.bond/v1';
const fixture = JSON.parse(readFileSync(new URL('./fixtures/apinex-chat-mock.json', import.meta.url)));
const schema = operationOutputSchema('gap_analysis');
const request = {
  model: 'gpt-6-luna',
  messages: [
    { role: 'system', content: 'Return a JSON gap analysis of this synthetic example.' },
    { role: 'user', content: 'Job: SQL and Python required. Synthetic CV: Built SQL reports.' },
  ],
  store: false,
  tools: [],
  max_completion_tokens: 2048,
  response_format: {
    type: 'json_schema',
    json_schema: { name: 'ci_gap_analysis_v1', strict: true, schema: responseJsonSchema('gap_analysis') },
  },
};

function mockClient(response, status = 200) {
  let calls = 0;
  return {
    get calls() { return calls; },
    sdk: new OpenAI({
      baseURL,
      apiKey: 'apinex-contract-fixture-only',
      adminAPIKey: null,
      organization: null,
      project: null,
      maxRetries: 0,
      logLevel: 'off',
      fetchOptions: { redirect: 'error' },
      async fetch(url, init) {
        calls += 1;
        assert.equal(String(url), `${baseURL}/chat/completions`);
        assert.equal(init.method, 'POST');
        assert.equal(init.redirect, 'error');
        assert.deepEqual(JSON.parse(init.body), request);
        return Response.json(response, { status });
      },
    }),
  };
}

test('APInex local mock: SDK serializes the proposed contract and accepts documented response shape', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', async () => assert.fail('network disabled'));
  const client = mockClient(fixture);
  const completion = await client.sdk.chat.completions.create(request);
  assert.equal(client.calls, 1);
  assert.equal(network.mock.callCount(), 0);
  assert.equal(completion.model, request.model);
  assert.equal(completion.choices[0].finish_reason, 'stop');
  assert.deepEqual(schema.parse(JSON.parse(completion.choices[0].message.content)).gaps, ['python']);
  assert.equal(completion.usage.total_tokens, completion.usage.prompt_tokens + completion.usage.completion_tokens);
  // Published flat candidate rate: 0.075 USD per 1M tokens and ceil to balance microdollars.
  assert.equal(completion.usage.cost_tokens, Math.ceil(completion.usage.total_tokens * 0.075));
});

test('APInex local mock: missing usage and schema violations are detectable; HTTP failures do not retry', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', async () => assert.fail('network disabled'));
  const withoutUsage = structuredClone(fixture);
  delete withoutUsage.usage;
  withoutUsage.choices[0].message.content = '{"requirements":[]}';
  const incomplete = mockClient(withoutUsage);
  const completion = await incomplete.sdk.chat.completions.create(request);
  assert.equal(completion.usage, undefined);
  assert.equal(schema.safeParse(JSON.parse(completion.choices[0].message.content)).success, false);
  for (const status of [429, 503]) {
    const client = mockClient({ error: { message: 'Synthetic provider failure' } }, status);
    await assert.rejects(client.sdk.chat.completions.create(request), { status });
    assert.equal(client.calls, 1);
  }
  assert.equal(network.mock.callCount(), 0);
});
