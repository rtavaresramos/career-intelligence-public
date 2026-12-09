import { z } from 'zod';
import { containsDirectContact, normalize } from './grader/normalizer.ts';
import { matchSkills, requirements } from './grader/skill-matcher.ts';
import { evaluateDocuments } from './grader/scorer.ts';
import type { DocumentVersion, Evidence } from './profile.ts';
import type { DocumentKind, Requirement } from './grader/schema.ts';

const untrusted = /https?:|www\.|@|[<>]|\b(?:ignore|disregard|instru[cç][õo]es|instructions|full file|arquivo completo|declare dom[ií]nio)\b/iu;
const unsupported = /\b(?:nao|nem|never|not|no|introductory|tutorial|course|curso|estudei|aprendi|studied|learning|interested)\b/iu;
const documentedAction = /^(?:[-*•]\s*)?(?:i\s+)?(?:built|used|maintained|operated|implemented|wrote|ran|configured|tested|created|reviewed|construi|usei|mantive|operei|implementei|escrevi|executei|configurei|testei|criei|revisei|automatizei|consultei|empacotei)\b/i;
const clauses = (text: string) => text.split(/\r?\n|(?<=[.!?])\s+/).map(line => line.trim()).filter(Boolean);
const safe = (text: string) => text.length > 0 && text.length <= 400
  && !containsDirectContact(text) && !untrusted.test(text)
  && !/[\u0000-\u001f\u007f]/.test(text);

export function assistanceOptions(base: DocumentVersion, evidence: Evidence[]) {
  if (base.sourceKind === 'pdf') return [];
  const baseOptions = clauses(base.text).map((text, index) => ({ id: 'base-' + index, source: 'base' as const, text }));
  const evidenceOptions = evidence.flatMap((item, index) =>
    clauses(item.text).map((text, part) => ({ id: `evidence-${index}-${part}`, source: 'evidence' as const, text })));
  return [...baseOptions, ...evidenceOptions].filter(anchor => safe(anchor.text)).slice(0, 100);
}

type Anchor = ReturnType<typeof assistanceOptions>[number];
type AnchoredRequirement = { id: number; quote: string; requirement: Requirement };

export interface AssistanceRequest {
  scope: string;
  kind: DocumentKind;
  base: Anchor;
  evidence: Anchor[];
  requirements: AnchoredRequirement[];
}

export function prepareAssistanceRequest(
  base: DocumentVersion,
  evidence: Evidence[],
  jobDescription: string,
  selected: string,
  verifiedEvidence: string[],
): AssistanceRequest | null {
  const available = assistanceOptions(base, evidence);
  const chosen = available.find(anchor => anchor.id === selected && anchor.source === 'base');
  if (!chosen) return null;
  const verified = available.filter(anchor => anchor.source === 'evidence' && verifiedEvidence.includes(anchor.id)).slice(0, 4);
  const byTerm = new Map<string, Omit<AnchoredRequirement, 'id'>>();
  for (const quote of clauses(jobDescription).filter(quote => safe(quote) && !unsupported.test(normalize(quote))).slice(0, 40)) {
    for (const requirement of requirements(quote).requirements) {
      const previous = byTerm.get(requirement.canonical_term);
      if (!previous || previous.requirement.jdPriority !== 'must_have') {
        byTerm.set(requirement.canonical_term, { quote, requirement });
      }
    }
  }
  return {
    scope: crypto.randomUUID(),
    kind: base.kind,
    base: chosen,
    evidence: verified,
    requirements: [...byTerm.values()].map((row, id) => ({ id, ...row })).slice(0, 40),
  };
}

function supports(anchor: Anchor, requirement: AnchoredRequirement): boolean {
  const text = normalize(anchor.text);
  const firsthand = anchor.text.split(/\b(?:to|for|about|regarding|para|sobre)\b/i, 1)[0];
  return safe(anchor.text) && documentedAction.test(text) && !unsupported.test(text)
    && !/\b(?:colleague|colega|coworker|other people|outra pessoa)\b/.test(text)
    && matchSkills([requirement.requirement], [{ section: 'evidence', text: firsthand }]).matched.length === 1;
}

const proposalSchema = z.strictObject({
  scope: z.uuid(),
  analysis: z.array(z.strictObject({ requirementId: z.number().int().nonnegative(), anchorId: z.string().max(100).nullable() })).max(40),
  appendAnchorId: z.string().max(100).nullable(),
});

export type AssistanceSimulator = (request: Readonly<AssistanceRequest>, signal: AbortSignal) => Promise<unknown>;

export const simulateAssistance: AssistanceSimulator = async request => {
  const anchors = [request.base, ...request.evidence];
  const analysis = request.requirements.map(requirement => ({
    requirementId: requirement.id,
    anchorId: anchors.find(anchor => supports(anchor, requirement))?.id ?? null,
  }));
  return { scope: request.scope, analysis, appendAnchorId: analysis.find(row => row.anchorId && row.anchorId !== request.base.id)?.anchorId ?? null };
};

export function validateAssistanceProposal(request: AssistanceRequest, raw: unknown) {
  const parsed = proposalSchema.safeParse(raw);
  if (!parsed.success || parsed.data.scope !== request.scope || parsed.data.analysis.length !== request.requirements.length) return null;
  const anchors = [request.base, ...request.evidence];
  const rows = [];
  for (const [index, requirement] of request.requirements.entries()) {
    const proposal = parsed.data.analysis[index];
    if (proposal.requirementId !== requirement.id) return null;
    const anchor = anchors.find(anchor => anchor.id === proposal.anchorId);
    if (proposal.anchorId !== null && (!anchor || !supports(anchor, requirement))) return null;
    rows.push({ ...requirement, anchor });
  }
  const addition = request.evidence.find(anchor => anchor.id === parsed.data.appendAnchorId);
  if (parsed.data.appendAnchorId !== null && (!addition || !rows.some(row => row.anchor?.id === addition.id))) return null;
  return { rows, addition };
}

export async function runLocalAssistance(
  enabled: boolean,
  approvedRequest: AssistanceRequest | null,
  simulate: AssistanceSimulator = simulateAssistance,
  milliseconds = 8_000,
) {
  if (!enabled || !approvedRequest) return null;
  const reviewed = structuredClone(approvedRequest);
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const raw: unknown = await Promise.race([
      simulate(structuredClone(reviewed), controller.signal),
      new Promise<null>(resolve => {
        timer = setTimeout(() => { controller.abort(); resolve(null); }, milliseconds);
      }),
    ]);
    return validateAssistanceProposal(reviewed, raw);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface AssistanceRevision {
  baseId: string;
  kind: DocumentKind;
  before: string;
  after: string;
  text: string;
}

export function buildAssistanceRevision(base: DocumentVersion, request: AssistanceRequest, addition: Anchor | undefined): AssistanceRevision | null {
  if (!addition || !request.evidence.some(anchor => anchor.id === addition.id && anchor.text === addition.text)
    || request.kind !== base.kind || !assistanceOptions(base, []).some(anchor =>
      anchor.id === request.base.id && anchor.text === request.base.text)
    || base.text.includes(addition.text)) return null;
  const offset = base.text.indexOf(request.base.text);
  if (offset !== base.text.lastIndexOf(request.base.text)) return null;
  const after = `${request.base.text}\n${addition.text}`;
  return Object.freeze({
    baseId: base.id,
    kind: base.kind,
    before: request.base.text,
    after,
    text: base.text.slice(0, offset) + after + base.text.slice(offset + request.base.text.length),
  });
}

export async function saveApprovedRevision(
  revision: AssistanceRevision,
  approved: AssistanceRevision | null,
  persist: (revision: AssistanceRevision) => Promise<void>,
) {
  if (revision !== approved) return false;
  await persist(revision);
  return true;
}

export function gradeApprovedRevision(revision: AssistanceRevision, approved: AssistanceRevision | null, job: { jobDescription: string; company?: string; role?: string }) {
  if (revision !== approved) return null;
  const outcome = evaluateDocuments({ ...job, documents: { [revision.kind]: revision.text } });
  return outcome.ok && outcome.report.status === 'complete' ? outcome.report : null;
}

export async function downloadApprovedRevision(
  revision: AssistanceRevision,
  approved: AssistanceRevision | null,
  job: Parameters<typeof gradeApprovedRevision>[2],
  download: (revision: AssistanceRevision) => Promise<void>,
) {
  const report = gradeApprovedRevision(revision, approved, job);
  if (!report) return null;
  await download(revision);
  return report;
}
