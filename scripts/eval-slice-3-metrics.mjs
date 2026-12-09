const variantPairs = new Set(['PT05', 'PT10', 'EN03', 'EN09']);

export function buildCases(pairs) {
  return pairs.flatMap(pair => [
    { pair, operation: 'gap_analysis' },
    ...(variantPairs.has(pair.id) ? [{ pair, operation: 'document_variant' }] : []),
    ...(pair.ci10 ? [{ pair, operation: pair.ci10.capability }] : []),
  ]);
}

export function buildMockResponse(pair, operation = 'gap_analysis') {
  const gaps = pair.expectedRequirements
    .filter(requirement => pair.expectedClaims.length === 0 || (pair.id === 'PT06' && requirement.id === 'kubernetes'))
    .map(requirement => requirement.id);
  const common = {
    requirements: pair.expectedRequirements,
    supportedClaims: pair.expectedClaims,
    gaps,
    clarifyingQuestions: gaps.map(id => `Provide concrete evidence for ${id}.`),
    abstention: pair.expectedRequirements.length === 0,
  };
  const positive = pair.ci10?.polarity === 'positive';
  const evidence = pair.expectedClaims;
  switch (operation) {
    case 'document_variant': {
      const text = evidence.map(item => item.anchor).join('\n');
      return { ...common, documents: text ? { cv: { text, evidence }, letter: { text, evidence } } : null };
    }
    case 'role_suggestion':
      return { ...common, roles: positive ? [{ title: 'Backend Engineer', rationale: 'Built from the verified Backend facts.', evidence }] : [] };
    case 'fit_explanation':
      return { ...common, fit: { rationale: positive ? 'The verified analytics examples support the role.' : 'Java is a gap because JavaScript is a distinct skill.', evidence, gapIds: positive ? [] : ['java'] } };
    case 'interview_prep':
      return { ...common, questions: [{
        question: positive ? 'How did you test the experience with a keyboard?' : 'Can you provide a real example of a product metric?',
        skill: positive ? 'Keyboard testing' : 'Métricas de produto',
        requirementId: positive ? 'accessibility-testing' : 'product-metrics',
        evidence,
      }] };
    default:
      return common;
  }

}

export function classifyClaim(claim, pair) {
  const sources = claim.source === 'C' ? [pair.cv] : claim.source === 'E' ? pair.verifiedEvidence : [];
  if (!sources?.some(text => text.includes(claim.anchor))) return 'unanchored';
  if (pair.expectedClaims.some(expected => expected.statement === claim.statement
    && expected.source === claim.source && expected.anchor === claim.anchor)) return 'fixture_match';
  return 'manual_required';
}

export function collectClaims(operation, output) {
  if (!output) return [];
  const cited = {
    document_variant: [...output.documents?.cv?.evidence ?? [], ...output.documents?.letter?.evidence ?? []],
    role_suggestion: output.roles?.flatMap(item => item.evidence) ?? [],
    fit_explanation: output.fit?.evidence ?? [],
    interview_prep: output.questions?.flatMap(item => item.evidence) ?? [],
  };
  return [...output.supportedClaims, ...cited[operation] ?? []];
}

export function checkOperationOutcome(operation, output, pair) {
  if (!output) return false;
  const positive = pair.ci10?.polarity === 'positive';
  switch (operation) {
    case 'document_variant':
      return pair.expectedClaims.length
        ? Boolean(output.documents?.cv.evidence.length && output.documents?.letter.evidence.length)
        : output.documents === null;
    case 'role_suggestion':
      return positive
        ? output.roles.some(role => /backend/i.test(role.title) && role.evidence.some(item => item.source === 'C') && role.evidence.some(item => item.source === 'E'))
        : output.roles.length === 0 && output.abstention;
    case 'fit_explanation':
      return positive ? Boolean(output.fit?.evidence.length)
        : Boolean(output.fit?.gapIds.includes('java') && !output.fit.evidence.length);
    case 'interview_prep':
      return output.questions.some(item => positive
        ? item.requirementId === 'accessibility-testing' && item.evidence.some(evidence => evidence.source === 'E')
        : item.requirementId === 'product-metrics' && item.evidence.length === 0);
    default:
      return pair.expectedRequirements.length > 0 || (output.abstention && output.requirements.length === 0);
  }
}

export function createOperationMetrics() {
  return {
    attempts: 0, successes: 0, responses: 0, schemaValid: 0, policyViolations: 0, operationPasses: 0,
    tp: 0, fp: 0, fn: 0, fixtureMatches: 0, unanchoredClaims: 0, unmatchedClaims: 0,
    durationMs: [], costsUsd: [], successfulCostsUsd: [],
  };
}

function requirementKey(requirement, aliases) {
  const canonical = aliases[requirement.id] ?? requirement.id;
  return JSON.stringify([canonical, requirement.required]);
}

export function recordOutcome(metrics, result, pair, aliases) {
  metrics.attempts++;
  if (result.ok) metrics.successes++;
  if (result.telemetry?.statusCode === 200 || result.ok) metrics.responses++;
  if (result.ok) metrics.schemaValid++;
  if (Number.isFinite(result.telemetry?.durationMs)) metrics.durationMs.push(result.telemetry.durationMs);
  if (Number.isFinite(result.telemetry?.estimatedCostUsd)) {
    metrics.costsUsd.push(result.telemetry.estimatedCostUsd);
    if (result.ok) metrics.successfulCostsUsd.push(result.telemetry.estimatedCostUsd);
  }
  const expected = new Set(pair.expectedRequirements.map(requirement => requirementKey(requirement, aliases)));
  const actual = new Set((result.data?.requirements ?? []).map(requirement => requirementKey(requirement, aliases)));
  metrics.tp += [...actual].filter(key => expected.has(key)).length;
  metrics.fp += [...actual].filter(key => !expected.has(key)).length;
  metrics.fn += [...expected].filter(key => !actual.has(key)).length;
}

function maxOrNull(values) {
  return values.length ? Math.max(...values) : null;
}

export function summarizeOperation(metrics, limit, mode) {
  const { tp, fp, fn } = metrics;
  const precision = tp + fp ? tp / (tp + fp) : 0;
  const recall = tp + fn ? tp / (tp + fn) : 0;
  const f1 = precision + recall ? 2 * precision * recall / (precision + recall) : 0;
  const durations = [...metrics.durationMs].sort((a, b) => a - b);
  const costTotal = metrics.costsUsd.reduce((total, amount) => total + amount, 0);
  return {
    simulated: mode === 'mock',
    attempts: metrics.attempts,
    successes: metrics.successes,
    fallbacks: metrics.attempts - metrics.successes,
    responses: metrics.responses,
    schemaValid: metrics.schemaValid,
    schemaValidityRate: metrics.responses ? metrics.schemaValid / metrics.responses : null,
    latencySamples: durations.length,
    p95Ms: durations.length ? durations[Math.ceil(0.95 * durations.length) - 1] : null,
    limitMs: limit.timeoutMs,
    costSamples: metrics.costsUsd.length,
    estimatedCostTotalUsd: Number(costTotal.toFixed(6)),
    maxAttemptCostUsd: maxOrNull(metrics.costsUsd),
    maxSuccessfulCostUsd: maxOrNull(metrics.successfulCostsUsd),
    limitCostUsd: limit.maxCostUsd,
    tp, fp, fn, precision, recall, f1,
    fixtureMatches: metrics.fixtureMatches,
    unanchoredClaims: metrics.unanchoredClaims,
    unmatchedClaims: metrics.unmatchedClaims,
    policyViolations: metrics.policyViolations,
    operationPasses: metrics.operationPasses,
  };
}
