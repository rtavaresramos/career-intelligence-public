import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  countEnabledSources,
  evaluateOnboardingJourney,
  getRouteLockReason,
} from '../src/domain/onboarding-journey.ts';
import { emptyProfileState } from '../src/domain/profile.ts';

function makeProfileState(overrides = {}) {
  const base = emptyProfileState();
  return {
    ...base,
    ...overrides,
    profile: {
      ...base.profile,
      ...(overrides.profile ?? {}),
    },
  };
}

describe('Onboarding progressive journey (T-041)', () => {
  it('starts at 0% with manual applications available in clean Personal mode', () => {
    const journey = evaluateOnboardingJourney({
      profileState: emptyProfileState(),
      enabledSourcesCount: 0,
      applicationsCount: 0,
      mode: 'personal',
    });

    assert.equal(journey.percent, 0);
    assert.equal(journey.defaultRoute, '#/visao-geral');
    assert.equal(journey.missingItems.length, 5);
    assert.deepEqual(journey.unlocks, {
      documents: false,
      grader: false,
      sources: true,
      applications: true,
    });
    assert.equal(journey.steps[0].status, 'available');
    assert.equal(journey.steps[1].status, 'locked');
    assert.equal(journey.steps[2].status, 'available');
    assert.ok(getRouteLockReason('#/documentos', journey));
    assert.ok(getRouteLockReason('#/grader', journey));
    assert.equal(getRouteLockReason('#/fontes', journey), null);
    assert.equal(getRouteLockReason('#/sources', journey), null);
    assert.equal(getRouteLockReason('#/', journey), null);
    assert.equal(getRouteLockReason('#/visao-geral', journey), null);
    assert.equal(getRouteLockReason('#/perfil', journey), null);
    assert.deepEqual(journey.steps.map((step) => step.href), [
      '#/perfil',
      '#/perfil?secao=documentos',
      '#/',
    ]);
  });

  it('unlocks Documentos once targetRole and at least one profile detail are filled', () => {
    const onlyRole = evaluateOnboardingJourney({
      profileState: makeProfileState({ profile: { targetRole: 'Engenharia de Frontend' } }),
      enabledSourcesCount: 0,
      applicationsCount: 0,
      mode: 'personal',
    });
    assert.equal(onlyRole.percent, 25);
    assert.equal(onlyRole.unlocks.documents, false);

    const readyProfile = evaluateOnboardingJourney({
      profileState: makeProfileState({
        profile: {
          targetRole: 'Engenharia de Frontend',
          skills: 'React, TypeScript',
        },
      }),
      enabledSourcesCount: 0,
      applicationsCount: 0,
      mode: 'personal',
    });
    assert.equal(readyProfile.percent, 50);
    assert.equal(readyProfile.unlocks.documents, true);
    assert.equal(readyProfile.unlocks.grader, false);
    assert.equal(readyProfile.unlocks.sources, true);
    assert.equal(readyProfile.unlocks.applications, true);
    assert.equal(readyProfile.defaultRoute, '#/visao-geral');
    assert.equal(getRouteLockReason('#/documentos', readyProfile), null);
  });

  it('unlocks resume analysis once a document is saved', () => {
    const journey = evaluateOnboardingJourney({
      profileState: makeProfileState({
        profile: {
          targetRole: 'Engenharia de Frontend',
          experience: '5 anos com React e Design Systems',
        },
        documents: [
          {
            id: 'doc-1',
            kind: 'cv',
            title: 'Currículo base',
            text: 'Experiência em React',
            version: 1,
            createdAt: '2026-11-28T10:00:00.000Z',
          },
        ],
      }),
      enabledSourcesCount: 0,
      applicationsCount: 0,
      mode: 'personal',
    });

    assert.equal(journey.percent, 65);
    assert.equal(journey.unlocks.documents, true);
    assert.equal(journey.unlocks.grader, true);
    assert.equal(journey.unlocks.sources, true);
    assert.equal(journey.unlocks.applications, true);
    assert.equal(getRouteLockReason('#/grader', journey), null);
    assert.equal(getRouteLockReason('#/fontes', journey), null);
    assert.equal(getRouteLockReason('#/sources', journey), null);
    assert.equal(getRouteLockReason('#/', journey), null);
  });

  it('keeps applications available when older source settings or jobs exist and in Demo mode', () => {
    const withSource = evaluateOnboardingJourney({
      profileState: makeProfileState({
        profile: { targetRole: 'Frontend', locationFilter: 'Remoto' },
        documents: [{ id: 'doc-1', kind: 'cv', title: 'CV', text: 'CV', version: 1, createdAt: '2026-11-28T10:00:00.000Z' }],
      }),
      enabledSourcesCount: 1,
      applicationsCount: 0,
      mode: 'personal',
    });
    assert.equal(withSource.unlocks.applications, true);
    assert.equal(withSource.defaultRoute, '#/visao-geral');
    assert.equal(getRouteLockReason('#/visao-geral', withSource), null);

    const withJob = evaluateOnboardingJourney({
      profileState: emptyProfileState(),
      enabledSourcesCount: 0,
      applicationsCount: 1,
      mode: 'personal',
    });
    assert.equal(withJob.unlocks.applications, true);
    assert.equal(withJob.defaultRoute, '#/visao-geral');

    const demo = evaluateOnboardingJourney({
      profileState: emptyProfileState(),
      enabledSourcesCount: 0,
      applicationsCount: 0,
      mode: 'demo',
    });
    assert.equal(demo.unlocks.applications, true);
    assert.equal(demo.unlocks.documents, true);
    assert.equal(demo.unlocks.grader, true);
    assert.equal(demo.unlocks.sources, true);
    assert.equal(demo.defaultRoute, '#/visao-geral');
  });

  it('computes 100% completeness with zero missing items and counts configured sources accurately', () => {
    const complete = evaluateOnboardingJourney({
      profileState: makeProfileState({
        profile: {
          targetRole: 'Staff Frontend Engineer',
          salaryRange: 'R$ 18.000/mês',
          experience: '8 anos construindo interfaces acessíveis',
        },
        evidence: [{ id: 'ev-1', text: 'Migrei o design system para UI Lab.' }],
        documents: [{ id: 'doc-1', kind: 'cv', title: 'CV 2026', text: 'CV completo', version: 1, createdAt: '2026-11-28T10:00:00.000Z' }],
      }),
      enabledSourcesCount: 3,
      applicationsCount: 2,
      mode: 'personal',
    });

    assert.equal(complete.percent, 100);
    assert.deepEqual(complete.missingItems, []);
    assert.equal(complete.steps.every((step) => step.status === 'completed'), true);
    assert.equal(complete.defaultRoute, '#/visao-geral');

    const sourceIds = ['linkedin', 'greenhouse', 'lever'];
    assert.equal(countEnabledSources({}, sourceIds), 0);
    assert.equal(countEnabledSources({ linkedin: true }, sourceIds), 3);
    assert.equal(countEnabledSources({ linkedin: false, greenhouse: false, lever: false }, sourceIds), 0);
  });
});
