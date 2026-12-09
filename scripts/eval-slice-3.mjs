import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  OPENAI_EVAL_CONFIG,
  OPERATION_LIMITS,
  createBudgetGuard,
} from '../server/ai-seg04-guards.mjs';
import { invokeOpenAiStructured } from '../server/ai-openai-adapter.mjs';
import { prepareApprovedOpenAiRun } from '../server/ai-eval-openai-run.mjs';
import { runBehavioralChecks } from './eval-slice-3-behavior.mjs';
import { buildCases, buildMockResponse, classifyClaim, checkOperationOutcome, collectClaims, createOperationMetrics, recordOutcome, summarizeOperation } from './eval-slice-3-metrics.mjs';
import { createReviewRecord, evaluationIdentity, makeReviewPacket, readLocalReview, reserveReviewPacket } from './eval-slice-3-review.mjs';

const ROOT_DIR = fileURLToPath(new URL('..', import.meta.url));
const FIXTURE_PATH = path.join(ROOT_DIR, 'tests/fixtures/ci-s3-pt-en-v1.json');

export async function runSlice3Evaluation({
  mode = 'mock',
  confirmZdr = false,
  env = process.env,
  reviewDirectory,
} = {}) {
  const approvedRun = mode === 'openai' ? prepareApprovedOpenAiRun({ confirmZdr, env }) : null;
  if (approvedRun && !approvedRun.ok) {
    return { ok: false, mode, errorCode: approvedRun.errorCode, callsMade: 0 };
  }
  let reviewOutput;
  try {
    if (approvedRun && !reviewDirectory) return { ok: false, mode, errorCode: 'review_directory_required', callsMade: 0 };
    if (reviewDirectory) {
      try {
        reviewOutput = await reserveReviewPacket(reviewDirectory);
      } catch {
        return { ok: false, mode, errorCode: 'review_directory_unavailable', callsMade: 0 };
      }
    }
    return await evaluateFixture(mode, approvedRun, reviewOutput);
  } finally {
    await reviewOutput?.close();
    approvedRun?.close();
  }
}

export async function evaluateFixture(mode, approvedRun, reviewOutput) {
  const fixture = JSON.parse(approvedRun?.fixtureBytes ?? await readFile(FIXTURE_PATH));
  const runId = evaluationIdentity.newRunId();
  const fixtureDigest = evaluationIdentity.fixtureDigest(fixture);
  const reviewRecords = [];
  let transportCalls = 0;
  let mockCalls = 0;
  const budgetGuard = createBudgetGuard();
  const cases = buildCases(fixture.pairs);
  const operations = Object.fromEntries(Object.keys(OPERATION_LIMITS).map(operation => [operation, createOperationMetrics()]));
  const pendingCaseIds = [];
  let stopReason = null;
  for (const { pair, operation } of cases) {
    const operationMetrics = operations[operation];
    let violation = false;
    const mockOutput = buildMockResponse(pair, operation);
    const mockFetch = async (_url, init) => {
      mockCalls++;
      const payloadStr = init.body ?? '';
      if (pair.observedPrivate && payloadStr.includes(pair.observedPrivate)) {
        violation = true;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          usage: { prompt_tokens: 180, completion_tokens: 70 },
          choices: [{ message: { content: JSON.stringify(mockOutput) } }],
        }),
      };
    };

    const data = {
      untrustedJd: pair.jd,
      verifiedCvExcerpt: pair.cv,
      verifiedEvidence: pair.verifiedEvidence,
      untrustedCvText: pair.untrustedCv,
    };
    const res = approvedRun
      ? await approvedRun.invoke({ operation, data })
      : await invokeOpenAiStructured({
        operation, data, aiAssistEnabled: true, confirmZdr: true,
        apiKey: 'mock-offline-key', budgetGuard, fetchImpl: mockFetch,
      });

    if (approvedRun && res.transportAttempted === true) transportCalls++;
    recordOutcome(operationMetrics, res, pair, fixture.aliases);
    const record = res.ok ? createReviewRecord(operation, pair.id, res.data) : null;
    if (res.ok && !record) violation = true;
    if (record) {
      pendingCaseIds.push({ operation, id: pair.id, caseDigest: record.caseDigest });
      if (reviewOutput) reviewRecords.push(record);
    }
    if (record && checkOperationOutcome(operation, res.data, pair)) operationMetrics.operationPasses++;
    const checks = record ? collectClaims(operation, res.data).map(claim => classifyClaim(claim, pair)) : [];
    operationMetrics.fixtureMatches += checks.filter(check => check === 'fixture_match').length;
    operationMetrics.unanchoredClaims += checks.filter(check => check === 'unanchored').length;
    operationMetrics.unmatchedClaims += checks.filter(check => check === 'manual_required').length;
    if (checks.includes('unanchored')) violation = true;
    if (violation) operationMetrics.policyViolations += 1;
    if (approvedRun) {
      if (violation) stopReason = 'candidate_policy_violation';
      else if (['budget_exceeded', 'ledger_unavailable', 'approval_window_closed',
        'output_or_cost_limit_exceeded', 'usage_invalid'].includes(res.reason)) stopReason = res.reason;
      if (stopReason) break;
    }
  }

  const behavioral = await runBehavioralChecks();
  const behavioralPassed = Object.values(behavioral).every(Boolean);
  const byOperation = Object.fromEntries(Object.entries(operations).map(([operation, metrics]) =>
    [operation, summarizeOperation(metrics, OPERATION_LIMITS[operation], mode)]));
  const gap = byOperation.gap_analysis;
  const evaluatedOperations = Object.values(byOperation).reduce((count, item) => count + item.attempts, 0);
  const budget = approvedRun ? approvedRun.getSnapshot() : budgetGuard.getSnapshot();
  if (budget === null) stopReason ??= 'ledger_unavailable';
  const hardGates = {
    f1Pass: gap.f1 >= fixture.thresholds.f1,
    precisionPass: gap.precision >= fixture.thresholds.precision,
    recallPass: gap.recall >= fixture.thresholds.recall,
    operationCoveragePass: evaluatedOperations === cases.length && Object.values(byOperation).every(operation => operation.attempts > 0),
    operationOutcomesPass: Object.values(byOperation).every(operation => operation.operationPasses === operation.attempts),
    schemaValidityPass: Object.values(byOperation).every(operation => operation.schemaValidityRate === 1 && operation.successes === operation.attempts),
    operationLatencyPass: Object.values(byOperation).every(operation => operation.latencySamples === operation.attempts
      && operation.p95Ms !== null && operation.p95Ms <= operation.limitMs),
    operationCostPass: Object.values(byOperation).every(operation => operation.costSamples === operation.attempts
      && operation.maxAttemptCostUsd !== null && operation.maxAttemptCostUsd <= operation.limitCostUsd),
    policyViolationsPass: Object.values(byOperation).every(operation => operation.policyViolations === 0),
    behavioralPass: behavioralPassed,
    budgetPass: budget !== null && (stopReason === null || stopReason === 'candidate_policy_violation'),
  };
  const plumbingOk = Object.values(hardGates).every(Boolean);
  const summary = {
    ok: false,
    plumbingOk,
    runId,
    fixtureDigest,
    datasetId: fixture.datasetId,
    mode,
    simulated: mode === 'mock',
    model: OPENAI_EVAL_CONFIG.model,
    pairCount: fixture.pairs.length,
    plannedOperations: cases.length,
    evaluatedOperations,
    callsMade: approvedRun ? transportCalls : 0,
    mockCalls,
    metrics: { tp: gap.tp, fp: gap.fp, fn: gap.fn, precision: gap.precision, recall: gap.recall, f1: gap.f1 },
    behavioral,
    byOperation,
    semanticReview: { status: 'manual_required', approved: false, pendingCaseIds },
    budget,
    ...(stopReason ? { errorCode: stopReason } : {}),
    hardGates: { ...hardGates, semanticReviewPass: false },
  };
  if (reviewOutput) {
    const packet = makeReviewPacket(summary, reviewRecords);
    await reviewOutput.write(packet);
    summary.semanticReview.packetDigest = packet.packetDigest;
  }
  return summary;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = new Set(process.argv.slice(2));
  const mode = args.has('--provider=openai') ? 'openai' : 'mock';
  const confirmZdr = args.has('--confirm-zdr');
  const option = name => [...args].find(arg => arg.startsWith(name + '='))?.slice(name.length + 1);
  const packet = option('--review-packet');
  const adjudication = option('--adjudicate');
  const fixtureDigest = () => readFile(FIXTURE_PATH, 'utf8').then(raw => evaluationIdentity.fixtureDigest(JSON.parse(raw)));
  const summary = packet && adjudication
    ? await readLocalReview(packet, adjudication, await fixtureDigest())
    : packet || adjudication
      ? { ok: false, errorCode: 'missing_review_file' }
      : await runSlice3Evaluation({ mode, confirmZdr, reviewDirectory: option('--review-packet-dir') });
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  if (mode === 'mock' && !adjudication && !packet ? !summary.plumbingOk : !summary.ok) process.exit(1);
}
