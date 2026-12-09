import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

register(new URL('./tsx-loader.mjs', import.meta.url));

const { AppViewSwitch } = await import('../src/components/app-view-switch.tsx');
const { focusRouteMain } = await import('../src/hooks/use-route-focus.ts');
const { getRouteLockReason } = await import('../src/domain/onboarding-journey.ts');
const { emptyProfileState } = await import('../src/domain/profile.ts');
const { evaluateOnboardingJourney } = await import('../src/domain/onboarding-journey.ts');

function source(relativePath) {
  return readFileSync(new URL(relativePath, import.meta.url), 'utf8');
}

function noop() {}

function storage() {
  return {
    mode: 'personal',
    listApplications: async () => [],
    listPreferenceSignals: async () => [],
    listSourcePreferences: async () => ({}),
    setSourcePreference: async () => {},
    createApplication: async () => ({}),
    updateApplication: async () => ({}),
    deleteApplication: async () => {},
    moveApplication: async () => {},
    listActivityLog: async () => [],
  };
}

function profileRepository() {
  return { read: async () => emptyProfileState(), change: async () => emptyProfileState() };
}

function baseProps(overrides = {}) {
  return {
    route: '#/perfil',
    activeRouteId: null,
    activeJob: null,
    applications: [],
    preferenceSignals: [],
    declaredProfile: null,
    profile: undefined,
    loading: false,
    query: '',
    setQuery: noop,
    viewMode: 'kanban',
    setViewMode: noop,
    openCreateModal: noop,
    openEditModal: noop,
    openCapture: noop,
    navigateToDetail: noop,
    navigateToBoard: noop,
    moveStatus: async () => {},
    handlePreparation: async () => {},
    onRequestDelete: noop,
    onTriageAccept: noop,
    onTriageReject: noop,
    onUndoPreferenceSignal: noop,
    onResetPreferences: noop,
    repository: storage(),
    profileRepository: profileRepository(),
    evaluationRepository: undefined,
    journey: evaluateOnboardingJourney({
      profileState: emptyProfileState(),
      enabledSourcesCount: 1,
      applicationsCount: 0,
      mode: 'personal',
    }),
    enabledSourcesCount: 1,
    totalSourcesCount: 11,
    lockedReason: null,
    onStateChange: noop,
    onActivateDefaultSources: async () => {},
    onPreferencesChange: noop,
    canAnalyze: false,
    onAnalyze: noop,
    analysisJobId: '',
    onSelectAnalysisJobId: noop,
    ...overrides,
  };
}

function render(overrides) {
  return renderToStaticMarkup(React.createElement(AppViewSwitch, baseProps(overrides)));
}

describe('T-063 render regression: Perfil route', () => {
  it('renders the Perfil surface for canonical #/perfil without a query', () => {
    const html = render({ route: '#/perfil' });

    assert.match(html, /aria-label="Profile"/);
    assert.match(html, /Loading profile…/);
    assert.doesNotMatch(html, /aria-label="Applications"/);
    assert.doesNotMatch(html, /Visualização das candidaturas/);
  });

  it('renders Perfil without opening an accordion for an invalid section', () => {
    const html = render({ route: '#/perfil?secao=xyz' });

    assert.match(html, /aria-label="Profile"/);
    assert.doesNotMatch(html, /aria-expanded="true"/);
    assert.doesNotMatch(html, /aria-label="Applications"/);
    assert.doesNotMatch(html, /Visualização das candidaturas/);
  });
});

describe('T-063 render regression: analysis focus and unlock', () => {
  it('focuses the main element after navigation without scrolling', () => {
    const focused = [];
    const target = { id: 'main-content', focus: (options) => focused.push([target.id, options]) };
    const documentStub = { getElementById: (id) => (id === target.id ? target : null) };

    assert.equal(focusRouteMain(documentStub), 'main-content');
    assert.deepEqual(focused, [['main-content', { preventScroll: true }]]);
    assert.ok(!/focusTarget\.current\s*=\s*'analysis-panel'/.test(source('../src/app.tsx')));
  });

  it('hides detail analysis on deep links while grader is locked', () => {
    const journey = evaluateOnboardingJourney({
      profileState: emptyProfileState(),
      enabledSourcesCount: 1,
      applicationsCount: 0,
      mode: 'personal',
    });
    assert.equal(journey.unlocks.applications, true);
    assert.equal(journey.unlocks.grader, false);
    assert.equal(getRouteLockReason('#/vagas/demo-job-01', journey), null);

    const job = {
      id: 'demo-job-01',
      company: 'Empresa sintética',
      role: 'Vaga sintética',
      jobDescription: 'Descrição sintética.',
      status: 'Em preparo',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      statusEvents: [],
    };
    const detail = {
      route: '#/vagas/demo-job-01',
      activeRouteId: job.id,
      activeJob: job,
      lockedReason: null,
      evaluationRepository: {},
    };

    const blocked = render({ ...detail, journey });
    assert.match(blocked, /aria-labelledby="job-detail-title"/);
    assert.doesNotMatch(blocked, /id="analysis-panel"/);

    const allowed = render({
      ...detail,
      journey: { ...journey, unlocks: { ...journey.unlocks, grader: true } },
    });
    assert.match(allowed, /aria-labelledby="job-detail-title"/);
    assert.match(allowed, /id="analysis-panel"/);
  });
});
