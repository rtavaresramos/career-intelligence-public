import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import path from 'node:path';
import { BUDGET_LIMITS, OPENAI_EVAL_CONFIG } from './ai-seg04-guards.mjs';
import { SYNTHETIC_LEDGER_ID_PATTERN } from './ai-eval-ledger.mjs';

export const OPENAI_DEFAULT_ENDPOINT = 'https://eu.api.openai.com/v1/chat/completions';
const APPROVAL_START = Date.parse('2026-11-28T20:34:12.755Z');
const APPROVAL_END = APPROVAL_START + BUDGET_LIMITS.windowDays * 24 * 60 * 60 * 1000;
const approvedSha = /^[a-f\d]{64}$/;
const privateDir = path.join(userInfo().homedir, '.career-intelligence', 's3-03');
const BOUND_EXECUTION_FILES = [
  '../package.json',
  '../pnpm-lock.yaml',
  './ai-eval-openai-sdk.mjs',
  '../scripts/eval-slice-3.mjs',
  '../scripts/eval-slice-3-behavior.mjs',
  '../scripts/eval-slice-3-metrics.mjs',
  '../scripts/eval-slice-3-review.mjs',
  './ai-seg04-guards.mjs',
  './ai-openai-adapter.mjs',
  './ai-operation-output.mjs',
  './ai-eval-transport.mjs',
  './ai-eval-ledger.mjs',
  './ai-eval-openai-run.mjs',
];

export const SYNTHETIC_LEDGER_PATH = path.join(privateDir, 'budget.sqlite');

// Only a reviewed, committed approval may name the exact evidence, endpoint and
// key fingerprint. D-027 authorizes preparation, not an invented retention record.
const REVIEWED_APPROVAL = null;

function sha256(content) {
  return createHash('sha256').update(content).digest('hex');
}

export function hashSyntheticEvalExecution() {
  const hash = createHash('sha256');
  for (const path of BOUND_EXECUTION_FILES) {
    const file = readFileSync(new URL(path, import.meta.url));
    hash.update(`${path}\0${file.byteLength}\0`).update(file);
  }
  return hash.digest('hex');
}

export function matchSyntheticApproval(record, { evidence, dataset, apiKey, executionSha256, now }) {
  if (!Number.isFinite(now) || now < APPROVAL_START || now >= APPROVAL_END) {
    return { ok: false, errorCode: 'approval_window_closed' };
  }
  if (record?.decision !== 'D-027' || record?.scope !== 'S3-03'
    || record.dataset !== 'ci-s3-pt-en-v1' || record.model !== OPENAI_EVAL_CONFIG.model
    || record.endpoint !== OPENAI_DEFAULT_ENDPOINT || record.region !== 'eu'
    || record.retention !== 'zero' || !approvedSha.test(record.evidenceSha256 ?? '')
    || !approvedSha.test(record.datasetSha256 ?? '') || !approvedSha.test(record.keySha256 ?? '')
    || !SYNTHETIC_LEDGER_ID_PATTERN.test(record.ledgerId ?? '')
    || !approvedSha.test(record.executionSha256 ?? '') || !Number.isSafeInteger(record.validUntil)
    || record.validUntil > APPROVAL_END || now >= record.validUntil) {
    return { ok: false, errorCode: 'approval_evidence_required' };
  }
  if (!Buffer.isBuffer(evidence) || sha256(evidence) !== record.evidenceSha256
    || executionSha256 !== record.executionSha256
    || !Buffer.isBuffer(dataset) || sha256(dataset) !== record.datasetSha256
    || typeof apiKey !== 'string' || !apiKey || sha256(apiKey) !== record.keySha256) {
    return { ok: false, errorCode: 'approval_evidence_mismatch' };
  }
  return { ok: true, endpoint: record.endpoint, validUntil: record.validUntil, ledgerId: record.ledgerId };
}

export function loadReviewedOpenAiApproval(apiKey, now = Date.now()) {
  if (!REVIEWED_APPROVAL) return { ok: false, errorCode: 'approval_evidence_required' };
  try {
    const file = path.join(privateDir, 'seg-04-retention-evidence');
    const info = lstatSync(file);
    if (!info.isFile() || (info.mode & 0o077) !== 0 || info.size < 1 || info.size > 256 * 1024) {
      return { ok: false, errorCode: 'approval_evidence_required' };
    }
    const fixtureBytes = readFileSync(new URL('../tests/fixtures/ci-s3-pt-en-v1.json', import.meta.url));
    const approval = matchSyntheticApproval(REVIEWED_APPROVAL, {
      evidence: readFileSync(file), dataset: fixtureBytes, apiKey, now,
      executionSha256: hashSyntheticEvalExecution(),
    });
    return approval.ok ? { ...approval, fixtureBytes } : approval;
  } catch {
    return { ok: false, errorCode: 'approval_evidence_required' };
  }
}
