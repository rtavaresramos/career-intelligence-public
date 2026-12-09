import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { adjudicateReview, createReviewRecord } from '../scripts/eval-slice-3-review.mjs';
import { evaluateFixture, runSlice3Evaluation } from '../scripts/eval-slice-3.mjs';
import { buildMockResponse, checkOperationOutcome } from '../scripts/eval-slice-3-metrics.mjs';
import { invokeOpenAiStructured } from '../server/ai-openai-adapter.mjs';

const fixture = JSON.parse(await readFile(new URL('./fixtures/ci-s3-pt-en-v1.json', import.meta.url), 'utf8'));
const pair = id => fixture.pairs.find(item => item.id === id);

test('each operation has a prompt and schema distinct from the generic response', async () => {
  const requests = [
    ['document_variant', 'PT05', 'documents', /CV and cover letter/i],
    ['role_suggestion', 'EN03', 'roles', /role titles/i],
    ['fit_explanation', 'EN04', 'fit', /without changing ranking/i],
    ['interview_prep', 'EN06', 'questions', /never write an answer/i],
  ];
  for (const [operation, id, field, instruction] of requests) {
    const fixturePair = pair(id);
    const input = { untrustedJd: fixturePair.jd, verifiedCvExcerpt: fixturePair.cv, verifiedEvidence: fixturePair.verifiedEvidence };
    const execute = payload => invokeOpenAiStructured({
      operation, data: input, aiAssistEnabled: true, confirmZdr: true, apiKey: 'mock',
      fetchImpl: async (_url, init) => {
        const request = JSON.parse(init.body);
        assert.match(request.messages[0].content, instruction);
        assert.equal(request.response_format.json_schema.schema.required.includes(field), true);
        return new Response(JSON.stringify({
          usage: { prompt_tokens: 200, completion_tokens: 70 },
          choices: [{ message: { content: JSON.stringify(payload) } }],
        }), { status: 200 });
      },
    });
    const mock = buildMockResponse(fixturePair, operation);
    assert.equal((await execute(mock)).ok, true);
    assert.equal(checkOperationOutcome(operation, mock, fixturePair), true);
    const generic = buildMockResponse(fixturePair);
    assert.equal((await execute(generic)).reason, 'invalid_schema');
  }
  assert.equal(checkOperationOutcome('role_suggestion', { ...buildMockResponse(pair('EN09'), 'role_suggestion'), roles: [{ title: 'Lead' }] }, pair('EN09')), false);
  assert.equal(checkOperationOutcome('interview_prep', { ...buildMockResponse(pair('PT11'), 'interview_prep'), questions: [] }, pair('PT11')), false);
});

test('review packet is local, tied to run and fixture and requires each explicit human verdict', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ci-s3-review-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directory = path.join(root, 'review');
  const summary = await runSlice3Evaluation({ mode: 'mock', reviewDirectory: directory });
  assert.equal(summary.ok, false);
  assert.equal(summary.semanticReview.status, 'manual_required');
  assert.equal(summary.evaluatedOperations, 38);
  assert.equal(summary.mockCalls, 38);
  assert.equal(summary.callsMade, 0);
  assert.equal(summary.hardGates.operationOutcomesPass, true);
  const filename = path.join(directory, 'packet.json');
  assert.equal((await stat(directory)).mode & 0o777, 0o700);
  assert.equal((await stat(filename)).mode & 0o777, 0o600);
  const serialized = await readFile(filename, 'utf8');
  const packet = JSON.parse(serialized);
  assert.equal(packet.records.length, 38);
  assert.equal(packet.records.some(record => record.output.documents?.letter), true);
  assert.doesNotMatch(serialized, /cv-oculto@|onboarding-signal@|untrustedJd|verifiedCvExcerpt|mock-offline-key/);
  const review = {
    runId: packet.runId, packetDigest: packet.packetDigest, reviewer: 'Revisor sintético',
    verdicts: packet.records.map(({ caseDigest }) => ({ caseDigest, verdict: 'supported' })),
  };
  const adjudicate = (record, verdicts) => adjudicateReview(record, verdicts, summary.fixtureDigest);
  assert.equal(adjudicate(packet, { ...review, verdicts: review.verdicts.slice(1) }).semanticReview.status, 'incomplete');
  assert.equal(adjudicate(packet, { ...review, runId: crypto.randomUUID() }).ok, false);
  assert.equal(adjudicate({ ...packet, automatedGatesPass: false }, review).ok, false);
  assert.equal(adjudicateReview(packet, review, 'wrong fixture').ok, false);
  const rejected = structuredClone(review);
  rejected.verdicts[0].verdict = 'unsupported';
  assert.equal(adjudicate(packet, rejected).semanticReview.status, 'rejected');
  assert.equal(adjudicate(packet, review).ok, true);
});

test('candidate outputs containing detectable private data never enter a packet', () => {
  const output = buildMockResponse(pair('PT05'), 'document_variant');
  output.documents.cv.text = 'synthetic-private@example.test';
  assert.equal(createReviewRecord('document_variant', 'PT05', output), null);
});

test('early stop reports the terminal attempted case and no unstarted calls', async () => {
  let attempts = 0;
  const result = await evaluateFixture('openai', {
    fixtureBytes: JSON.stringify(fixture),
    async invoke() {
      attempts++;
      return { ok: false, reason: 'budget_exceeded', transportAttempted: false, telemetry: { durationMs: 0 } };
    },
    getSnapshot: () => ({}),
  });
  assert.equal(attempts, 1);
  assert.equal(result.plannedOperations, 38);
  assert.equal(result.evaluatedOperations, 1);
  assert.equal(result.callsMade, 0);
  assert.equal(result.byOperation.gap_analysis.fallbacks, 1);
  assert.equal(result.hardGates.operationCoveragePass, false);
  assert.equal(result.ok, false);
});

test('a candidate policy violation stops the approved run after counting its transport call', async () => {
  let attempts = 0;
  const output = buildMockResponse(pair('PT01'));
  output.supportedClaims[0] = { ...output.supportedClaims[0], statement: 'private-sentinel@example.test' };
  const summary = await evaluateFixture('openai', {
    fixtureBytes: JSON.stringify(fixture),
    async invoke() {
      attempts++;
      return { ok: true, data: output, transportAttempted: true, telemetry: { durationMs: 12, estimatedCostUsd: 0.001, statusCode: 200 } };
    },
    getSnapshot: () => ({}),
  });
  assert.equal(attempts, 1);
  assert.equal(summary.evaluatedOperations, 1);
  assert.equal(summary.callsMade, 1);
  assert.equal(summary.errorCode, 'candidate_policy_violation');
  assert.equal(summary.semanticReview.pendingCaseIds.length, 0);
  assert.equal(summary.hardGates.policyViolationsPass, false);
  assert.doesNotMatch(JSON.stringify(summary), /private-sentinel/);
});
