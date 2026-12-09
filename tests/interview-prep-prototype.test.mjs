import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildLocalInterviewFallback,
  canApplyInterviewResponse,
  DEFAULT_INTERVIEW_PREP_SELECTION,
  evaluateInterviewPrep,
  interviewPrepFixtures,
} from '../src/domain/interview-prep-prototype.ts';

const [en06, pt11] = interviewPrepFixtures;

test('EN06 anchors keyboard testing to EN06-EV without claiming WCAG certification', () => {
  const outcome = evaluateInterviewPrep(en06, DEFAULT_INTERVIEW_PREP_SELECTION);
  assert.equal(outcome.kind, 'supported');
  assert.equal(outcome.items.length, 2);
  assert.equal(outcome.questions.length, 2);

  const reactItem = outcome.items[0];
  const a11yItem = outcome.items[1];
  assert.equal(reactItem.anchorId, 'EN06-CV');
  assert.equal(reactItem.support, 'Built an interface in React.');
  assert.equal(a11yItem.anchorId, 'EN06-EV');
  assert.equal(a11yItem.support, 'Tested onboarding with a keyboard');

  const keyboardQuestion = outcome.questions[1];
  assert.equal(keyboardQuestion.isGap, false);
  assert.equal(keyboardQuestion.isGeneral, false);
  assert.equal(keyboardQuestion.anchorId, 'EN06-EV');
  assert.equal(keyboardQuestion.anchorQuote, 'Tested onboarding with a keyboard');
  assert.match(keyboardQuestion.question, /keyboard/i);
  assert.ok(keyboardQuestion.skillToDemonstrate.length > 0);
  assert.match(keyboardQuestion.preparationPrompt, /EN06-EV/);

  const fullText = JSON.stringify(outcome);
  assert.doesNotMatch(fullText, /WCAG/i);

  const withoutEvidence = evaluateInterviewPrep(en06, {
    description: true,
    cv: true,
    evidence: false,
  });
  assert.equal(withoutEvidence.kind, 'supported');
  assert.equal(withoutEvidence.items[1].support, null);
  assert.equal(withoutEvidence.questions[1].isGap, true);
  assert.equal(withoutEvidence.questions[1].anchorId, null);
});

test('PT11 identifies product metrics gap and asks for a real example without fabricating answers', () => {
  const outcome = evaluateInterviewPrep(pt11, DEFAULT_INTERVIEW_PREP_SELECTION);
  assert.equal(outcome.kind, 'supported');
  assert.equal(outcome.items.length, 1);
  assert.equal(outcome.items[0].support, null);
  assert.equal(outcome.items[0].anchorId, null);
  assert.match(outcome.items[0].gapExplanation, /visual prototype.*product metrics/i);

  const practiceQuestion = outcome.questions[0];
  assert.equal(practiceQuestion.isGap, true);
  assert.equal(practiceQuestion.anchorId, null);
  assert.match(practiceQuestion.question, /real example.*product metrics/i);
  assert.match(practiceQuestion.preparationPrompt, /does not write/i);
  assert.doesNotMatch(practiceQuestion.question, /\d+%/);
  assert.doesNotMatch(practiceQuestion.preparationPrompt, /\d+%/);
});

test('empty selection, simulated failure, and disabled assistance fall back to deterministic local result', () => {
  const fallback = buildLocalInterviewFallback(en06);
  assert.equal(fallback.checklist.length, 2);
  assert.ok(fallback.generalQuestions.length >= 2);
  assert.ok(fallback.generalQuestions.every((q) => q.isGeneral && /general/i.test(q.label)));

  const emptyOutcome = evaluateInterviewPrep(en06, {
    description: false,
    cv: true,
    evidence: true,
  });
  assert.equal(emptyOutcome.kind, 'empty');
  assert.equal(emptyOutcome.localFallback.checklist.length, 2);
  assert.ok(emptyOutcome.localFallback.generalQuestions.every((q) => q.isGeneral));

  const failedOutcome = evaluateInterviewPrep(pt11, DEFAULT_INTERVIEW_PREP_SELECTION, {
    unavailable: true,
  });
  assert.equal(failedOutcome.kind, 'failed');
  assert.match(failedOutcome.reason, /without automatic retry/i);
  assert.equal(failedOutcome.localFallback.checklist.length, 1);
  assert.ok(failedOutcome.localFallback.generalQuestions.every((q) => q.isGeneral));

  const disabledOutcome = evaluateInterviewPrep(en06, DEFAULT_INTERVIEW_PREP_SELECTION, {
    assistanceEnabled: false,
  });
  assert.equal(disabledOutcome.kind, 'disabled');
  assert.equal(disabledOutcome.localFallback.checklist.length, 2);
  assert.ok(disabledOutcome.localFallback.generalQuestions.every((q) => q.isGeneral));
});

test('late response guard discards responses after close, job switch, selection/revision change, or disabling assistance', () => {
  const request = {
    fixtureId: en06.id,
    selection: DEFAULT_INTERVIEW_PREP_SELECTION,
    revision: 2,
  };
  const matching = {
    open: true,
    fixtureId: en06.id,
    selection: DEFAULT_INTERVIEW_PREP_SELECTION,
    revision: 2,
    assistanceEnabled: true,
  };

  assert.equal(canApplyInterviewResponse(request, matching), true);
  assert.equal(canApplyInterviewResponse(request, { ...matching, open: false }), false);
  assert.equal(canApplyInterviewResponse(request, { ...matching, fixtureId: pt11.id }), false);
  assert.equal(
    canApplyInterviewResponse(request, {
      ...matching,
      selection: { description: true, cv: true, evidence: false },
    }),
    false,
  );
  assert.equal(canApplyInterviewResponse(request, { ...matching, revision: 3 }), false);
  assert.equal(
    canApplyInterviewResponse(request, { ...matching, assistanceEnabled: false }),
    false,
  );
});
