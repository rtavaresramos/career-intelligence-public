import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyTargetRoleChoice,
  canApplyRoleSuggestionResponse,
  DEFAULT_ROLE_SUGGESTION_SELECTION,
  evaluateRoleSuggestions,
  roleSuggestionFixtures,
} from '../src/domain/role-suggestions-prototype.ts';

const [backend, openTeam] = roleSuggestionFixtures;

test('EN03 suggests Backend role citing EN03-CV and EN03-EV explicitly with literal anchors', () => {
  const outcome = evaluateRoleSuggestions(backend, DEFAULT_ROLE_SUGGESTION_SELECTION);
  assert.equal(outcome.kind, 'supported');
  assert.equal(outcome.suggestions.length, 1);

  const [suggestion] = outcome.suggestions;
  assert.equal(suggestion.title, 'Backend Engineer / Backend Development');
  assert.match(suggestion.rationale, /EN03-CV/);
  assert.match(suggestion.rationale, /EN03-EV/);
  assert.deepEqual(
    suggestion.sources.map((source) => source.id),
    ['EN03-CV', 'EN03-EV'],
  );
  assert.equal(suggestion.sources[0].excerpt, backend.cv);
  assert.equal(suggestion.sources[1].excerpt, backend.evidence);
  assert.ok(outcome.localRoles.includes('Engenharia de Backend'));
});

test('EN09 returns abstention without inventing specialty or seniority and offers local taxonomy fallback', () => {
  const outcome = evaluateRoleSuggestions(openTeam, DEFAULT_ROLE_SUGGESTION_SELECTION);
  assert.equal(outcome.kind, 'abstention');
  assert.match(outcome.reason, /specialty or seniority/);
  assert.match(outcome.nextStep, /Complete your Profile/);
  assert.ok(outcome.localRoles.length > 0);
  assert.equal(openTeam.suggestedRole, null);
});

test('target role is preserved until explicit confirmation', () => {
  const initialRole = backend.initialTargetRole;
  const outcome = evaluateRoleSuggestions(backend, DEFAULT_ROLE_SUGGESTION_SELECTION);
  assert.equal(outcome.kind, 'supported');
  assert.equal(backend.initialTargetRole, initialRole);

  const suggested = outcome.suggestions[0].title;
  assert.equal(applyTargetRoleChoice(initialRole, suggested, false), initialRole);
  assert.equal(applyTargetRoleChoice(initialRole, '   ', true), initialRole);
  assert.equal(applyTargetRoleChoice(initialRole, suggested, true), suggested);
});

test('empty selection, simulated failure without auto-retry, and disabled assistance fall back to local taxonomy', () => {
  const emptyOutcome = evaluateRoleSuggestions(backend, {
    context: true,
    cv: false,
    evidence: false,
  });
  assert.equal(emptyOutcome.kind, 'empty');
  assert.ok(emptyOutcome.localRoles.length > 0);

  const failedOutcome = evaluateRoleSuggestions(backend, DEFAULT_ROLE_SUGGESTION_SELECTION, {
    unavailable: true,
  });
  assert.equal(failedOutcome.kind, 'failed');
  assert.match(failedOutcome.reason, /without automatic retry/);
  assert.ok(failedOutcome.localRoles.length > 0);

  const disabledOutcome = evaluateRoleSuggestions(backend, DEFAULT_ROLE_SUGGESTION_SELECTION, {
    assistanceEnabled: false,
  });
  assert.equal(disabledOutcome.kind, 'disabled');
  assert.ok(disabledOutcome.localRoles.length > 0);
});

test('late response guard discards responses after close, scenario switch, selection/revision change, or disabling assistance', () => {
  const request = {
    fixtureId: backend.id,
    selection: DEFAULT_ROLE_SUGGESTION_SELECTION,
    revision: 2,
  };
  const matching = {
    open: true,
    fixtureId: backend.id,
    selection: DEFAULT_ROLE_SUGGESTION_SELECTION,
    revision: 2,
    assistanceEnabled: true,
  };

  assert.equal(canApplyRoleSuggestionResponse(request, matching), true);
  assert.equal(canApplyRoleSuggestionResponse(request, { ...matching, open: false }), false);
  assert.equal(canApplyRoleSuggestionResponse(request, { ...matching, fixtureId: openTeam.id }), false);
  assert.equal(
    canApplyRoleSuggestionResponse(request, {
      ...matching,
      selection: { context: true, cv: true, evidence: false },
    }),
    false,
  );
  assert.equal(canApplyRoleSuggestionResponse(request, { ...matching, revision: 3 }), false);
  assert.equal(
    canApplyRoleSuggestionResponse(request, { ...matching, assistanceEnabled: false }),
    false,
  );
});
