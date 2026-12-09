import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { checkResidualPiiAndSanitize } from '../server/ai-seg04-guards.mjs';

const sha256 = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const digest = z.string().regex(/^[a-f\d]{64}$/);
const reviewSchema = z.strictObject({
  runId: z.uuid(),
  packetDigest: digest,
  reviewer: z.string().trim().min(2).max(80),
  verdicts: z.array(z.strictObject({ caseDigest: digest, verdict: z.enum(['supported', 'unsupported']) })).max(100),
});

export function createReviewRecord(operation, pairId, output) {
  if (!output || !checkResidualPiiAndSanitize({ candidate: output }).ok) return null;
  const record = { operation, pairId, output };
  return { ...record, caseDigest: sha256(record) };
}

export function makeReviewPacket(summary, records) {
  const packet = {
    runId: summary.runId,
    datasetId: summary.datasetId,
    fixtureDigest: summary.fixtureDigest,
    mode: summary.mode,
    automatedGatesPass: summary.plumbingOk,
    plannedCases: summary.plannedOperations,
    records,
  };
  return { ...packet, packetDigest: sha256(packet) };
}

export async function reserveReviewPacket(directory) {
  await mkdir(directory, { mode: 0o700 });
  const pending = path.join(directory, '.pending-packet');
  const target = path.join(directory, 'packet.json');
  const handle = await open(pending, 'wx', 0o600);
  return {
    async write(packet) {
      await handle.writeFile(JSON.stringify(packet, null, 2) + '\n');
      await handle.sync();
      await rename(pending, target);
    },
    close: () => handle.close(),
  };
}

export function adjudicateReview(packet, candidate, currentFixtureDigest) {
  if (!packet || typeof packet !== 'object' || Array.isArray(packet)) return { ok: false, status: 'invalid_review' };
  const review = reviewSchema.safeParse(candidate);
  const body = { ...packet };
  delete body.packetDigest;
  if (!review.success || !Array.isArray(packet.records)
      || packet.fixtureDigest !== currentFixtureDigest
      || packet.packetDigest !== sha256(body)
      || review.data.runId !== packet.runId || review.data.packetDigest !== packet.packetDigest) {
    return { ok: false, status: 'invalid_review' };
  }
  const records = new Set(packet.records.map(item => item.caseDigest));
  const verdicts = new Map(review.data.verdicts.map(item => [item.caseDigest, item.verdict]));
  const validRecords = packet.records.every(({ caseDigest, ...record }) => caseDigest === sha256(record)
    && checkResidualPiiAndSanitize({ candidate: record.output }).ok);
  if (!validRecords || records.size !== packet.records.length || verdicts.size !== review.data.verdicts.length
      || [...verdicts.keys()].some(id => !records.has(id))) return { ok: false, status: 'invalid_review' };
  const complete = records.size > 0 && records.size === packet.plannedCases && verdicts.size === records.size;
  const rejected = [...verdicts.values()].filter(verdict => verdict === 'unsupported').length;
  const approved = complete && rejected === 0;
  return {
    ok: packet.automatedGatesPass === true && approved,
    runId: packet.runId, datasetId: packet.datasetId, mode: packet.mode, simulated: packet.mode === 'mock',
    semanticReview: { status: complete ? (approved ? 'approved' : 'rejected') : 'incomplete', approved, reviewed: verdicts.size, rejected },
  };
}

export async function readLocalReview(packetPath, reviewPath, fixtureDigest) {
  try {
    const [packet, review] = await Promise.all([readFile(packetPath, 'utf8'), readFile(reviewPath, 'utf8')]);
    return adjudicateReview(JSON.parse(packet), JSON.parse(review), fixtureDigest);
  } catch {
    return { ok: false, status: 'invalid_review' };
  }
}

export const evaluationIdentity = { newRunId: randomUUID, fixtureDigest: sha256 };
