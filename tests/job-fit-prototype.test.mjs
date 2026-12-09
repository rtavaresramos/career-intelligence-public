import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canApplyFitResponse,
  DEFAULT_FIT_SELECTION,
  evaluateJobFit,
  explainLocalPriority,
  fitFixtures,
  simulateJobFit,
} from '../src/domain/job-fit-prototype.ts';

const [product, java] = fitFixtures;

test('EN04 preserves separate literal anchors and prioritizes the synthetic target role', () => {
  const outcome = evaluateJobFit(product, DEFAULT_FIT_SELECTION);
  assert.equal(outcome.kind, 'supported');
  assert.equal(outcome.items.length, 2);
  assert.ok(
    outcome.items.every(
      ({ excerpt, support }) =>
        support !== null && product.description.includes(excerpt) && product.cv.includes(support),
    ),
  );
  assert.match(outcome.prioritySummary, /matches the synthetic target role/);
  assert.equal(simulateJobFit(product, DEFAULT_FIT_SELECTION, false)?.length, 2);
});

test('EN07 reports a Java gap despite JavaScript in CV and keeps the job eligible', () => {
  const outcome = evaluateJobFit(java, DEFAULT_FIT_SELECTION);
  assert.equal(outcome.kind, 'supported');
  assert.equal(outcome.items.length, 1);
  assert.equal(outcome.items[0].label, 'Java (required)');
  assert.equal(outcome.items[0].excerpt, 'Java is required.');
  assert.equal(outcome.items[0].support, null);
  assert.match(outcome.items[0].clarificationQuestion, /JavaScript.*Java/);
  assert.match(explainLocalPriority(java), /available for review, without priority/);

  const withoutCv = evaluateJobFit(product, { description: true, cv: false });
  assert.equal(withoutCv.kind, 'supported');
  assert.ok(withoutCv.items.every(({ support }) => support === null));
});

test('empty selection, simulated failure, and disabled assistance fall back to local result without claims', () => {
  const emptyOutcome = evaluateJobFit(product, { description: false, cv: true });
  assert.equal(emptyOutcome.kind, 'empty');
  assert.equal(emptyOutcome.localRequirements.length, 2);
  assert.equal(simulateJobFit(product, { description: false, cv: true }, false), null);

  const failedOutcome = evaluateJobFit(product, DEFAULT_FIT_SELECTION, { unavailable: true });
  assert.equal(failedOutcome.kind, 'failed');
  assert.match(failedOutcome.reason, /without automatic retry/);
  assert.equal(failedOutcome.localRequirements.length, 2);
  assert.equal(simulateJobFit(product, DEFAULT_FIT_SELECTION, true), null);

  const disabledOutcome = evaluateJobFit(product, DEFAULT_FIT_SELECTION, { assistanceEnabled: false });
  assert.equal(disabledOutcome.kind, 'disabled');
  assert.equal(disabledOutcome.localRequirements.length, 2);
});

test('late response guard discards responses after close, job switch, selection/revision change, or disabling assistance', () => {
  const request = { fixtureId: product.id, selection: DEFAULT_FIT_SELECTION, revision: 2 };
  const matching = {
    open: true,
    fixtureId: product.id,
    selection: DEFAULT_FIT_SELECTION,
    revision: 2,
    assistanceEnabled: true,
  };

  assert.equal(canApplyFitResponse(request, matching), true);
  assert.equal(canApplyFitResponse(request, { ...matching, open: false }), false);
  assert.equal(canApplyFitResponse(request, { ...matching, fixtureId: java.id }), false);
  assert.equal(
    canApplyFitResponse(request, { ...matching, selection: { description: true, cv: false } }),
    false,
  );
  assert.equal(canApplyFitResponse(request, { ...matching, revision: 3 }), false);
  assert.equal(canApplyFitResponse(request, { ...matching, assistanceEnabled: false }), false);
});
