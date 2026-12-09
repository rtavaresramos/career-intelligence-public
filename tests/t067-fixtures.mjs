import { readFileSync } from 'node:fs';
import { evaluateOnboardingJourney } from '../src/domain/onboarding-journey.ts';
import { emptyProfileState } from '../src/domain/profile.ts';

export { emptyProfileState };

export const sources = JSON.parse(
  readFileSync(new URL('../src/domain/job-sources.json', import.meta.url), 'utf8'),
);

export function collect(node, predicate, found = []) {
  if (Array.isArray(node)) {
    for (const child of node) collect(child, predicate, found);
  } else if (node && typeof node === 'object' && 'props' in node) {
    if (predicate(node)) found.push(node);
    collect(node.props.children, predicate, found);
  }
  return found;
}

export function textOf(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  if (node && typeof node === 'object' && 'props' in node) return textOf(node.props.children);
  return '';
}

export function byDisplayName(tree, name) {
  return collect(tree, (element) => element.type?.displayName === name);
}

export function fakeDocument(ids) {
  const elements = new Map();
  const doc = {
    activeElement: null,
    getElementById(id) { return elements.get(id) ?? null; },
  };
  for (const id of ids) {
    elements.set(id, {
      id,
      scrollCalls: [],
      focus() { doc.activeElement = this; },
      scrollIntoView(options) { this.scrollCalls.push(options); },
    });
  }
  return { doc, elements };
}

export function profileState({ evidence = [], activeDocuments = { cv: 'doc-1', letter: null } } = {}) {
  const base = emptyProfileState();
  return {
    ...base,
    profile: {
      ...base.profile,
      targetRole: 'Engenharia de Frontend',
      experience: '5 anos com React',
    },
    documents: [{
      id: 'doc-1',
      kind: 'cv',
      title: 'Currículo sintético',
      text: 'Experiência sintética com React',
      version: 1,
      createdAt: '2026-11-28T10:00:00.000Z',
    }],
    activeDocuments,
    evidence,
  };
}

export function journeyFor(state, enabledSourcesCount = sources.length) {
  return evaluateOnboardingJourney({
    profileState: state,
    enabledSourcesCount,
    applicationsCount: 0,
    mode: 'personal',
  });
}

export function accordionProps(overrides = {}) {
  const state = profileState();
  return {
    journey: journeyFor(state),
    state,
    storage: { listSourcePreferences: async () => ({}), setSourcePreference: async () => {} },
    busy: false,
    hasData: true,
    canAnalyze: true,
    enabledSourcesCount: 0,
    totalSourcesCount: sources.length,
    openSections: [],
    onOpenSectionsChange: () => {},
    onEditProfile: () => {},
    onOpenDocumentModal: () => {},
    onCompareDocuments: () => {},
    onActivate: () => {},
    onCapture: () => {},
    onPreferencesChange: () => {},
    onActivateDefaultSources: async () => {},
    onGoToDocuments: () => {},
    ...overrides,
  };
}

export function viewProps(overrides = {}) {
  return {
    loading: false,
    loadFailed: false,
    preferences: Object.fromEntries(sources.map((source) => [source.id, true])),
    errors: {},
    pending: {},
    alertRef: { current: null },
    onCapture: () => {},
    onRetryLoad: () => {},
    onToggle: () => {},
    ...overrides,
  };
}
