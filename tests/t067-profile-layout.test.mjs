import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

register(new URL('./tsx-loader.mjs', import.meta.url));

const { ProfileEvidenceSection } = await import('../src/components/profile-evidence-section.tsx');
const { ProfileLibraryAccordions } = await import('../src/components/profile-library-accordions.tsx');
const { ProfileDocumentsAccordion } = await import('../src/components/profile-documents-accordion.tsx');
const { ProfileSourcesAccordion } = await import('../src/components/profile-sources-accordion.tsx');
const { Accordion } = await import('@personal-platform/ui');
const { evaluateOnboardingJourney } = await import('../src/domain/onboarding-journey.ts');
const { emptyProfileState } = await import('../src/domain/profile.ts');

const sources = JSON.parse(
  readFileSync(new URL('../src/domain/job-sources.json', import.meta.url), 'utf8'),
);

function collect(node, predicate, found = []) {
  if (Array.isArray(node)) {
    for (const child of node) collect(child, predicate, found);
  } else if (node && typeof node === 'object' && 'props' in node) {
    if (predicate(node)) found.push(node);
    collect(node.props.children, predicate, found);
  }
  return found;
}

function textOf(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  if (node && typeof node === 'object' && 'props' in node) return textOf(node.props.children);
  return '';
}

function byDisplayName(tree, name) {
  return collect(tree, (element) => element.type?.displayName === name);
}

function buttonWithText(tree, label) {
  return collect(tree, (element) => element.type?.displayName === 'Button'
    && (textOf(element).includes(label) || String(element.props['aria-label'] ?? '').includes(label)))[0];
}

function triggerState(html, label) {
  const segment = html.split('<button').find((part) => part.includes('aria-expanded') && part.includes(label));
  return segment?.match(/aria-expanded="(true|false)"/)?.[1];
}

function profileState() {
  const base = emptyProfileState();
  return {
    ...base,
    profile: { ...base.profile, targetRole: 'Engenharia de Frontend', experience: '5 anos com React' },
    documents: [{
      id: 'doc-1',
      kind: 'cv',
      title: 'Currículo sintético',
      text: 'Experiência sintética com React',
      version: 1,
      createdAt: '2026-11-28T10:00:00.000Z',
    }],
    activeDocuments: { cv: 'doc-1', letter: null },
    evidence: [{ id: 'ev-1', text: 'Entreguei um design system.', createdAt: '2026-11-28T10:00:00.000Z' }],
  };
}

function journeyFor(state) {
  return evaluateOnboardingJourney({
    profileState: state,
    enabledSourcesCount: 1,
    applicationsCount: 0,
    mode: 'personal',
  });
}

function storage() {
  return { listSourcePreferences: async () => ({ linkedin: true }), setSourcePreference: async () => {} };
}

function accordionProps(overrides = {}) {
  const state = profileState();
  return {
    journey: journeyFor(state),
    state,
    storage: storage(),
    busy: false,
    hasData: true,
    canAnalyze: true,
    enabledSourcesCount: 1,
    totalSourcesCount: sources.length,
    openSections: [],
    onOpenSectionsChange: () => {},
    onEditProfile: () => {},
    onOpenDocumentModal: () => {},
    onActivate: () => {},
    onCapture: () => {},
    onPreferencesChange: () => {},
    onActivateDefaultSources: async () => {},
    onGoToDocuments: () => {},
    ...overrides,
  };
}

describe('T-067 Conquistas e entregas', () => {
  function evidenceProps(overrides = {}) {
    return {
      evidence: [],
      busy: false,
      cleanupPending: false,
      onAdd: () => {},
      onEdit: () => {},
      onRequestDelete: () => {},
      ...overrides,
    };
  }

  it('puts a single Add control in the card header before the empty state', () => {
    const opened = [];
    const tree = ProfileEvidenceSection(evidenceProps({ onAdd: () => opened.push('add') }));
    const [card] = byDisplayName(tree, 'Card');
    const [header] = byDisplayName(card, 'CardHeader');
    const [content] = byDisplayName(card, 'CardContent');
    const [emptyState] = byDisplayName(tree, 'EmptyState');
    const add = buttonWithText(header, 'Add an achievement');

    assert.ok(add, 'expected the Add control inside CardHeader');
    assert.equal(card.props.children.indexOf(header) < card.props.children.indexOf(content), true);
    assert.equal(emptyState.props.action, undefined, 'empty state must not repeat the action');
    assert.equal(byDisplayName(content, 'Button').length, 0);

    add.props.onClick();
    assert.deepEqual(opened, ['add']);
  });

  it('keeps the header control before the list with the same accessible label', () => {
    const tree = ProfileEvidenceSection(evidenceProps({
      evidence: [{ id: 'ev-1', text: 'Entrega sintética', createdAt: '2026-11-28T10:00:00.000Z' }],
    }));
    const html = renderToStaticMarkup(tree);

    assert.equal((html.match(/Add an achievement/g) ?? []).length, 1);
    assert.ok(html.indexOf('Add an achievement') < html.indexOf('<ul'));
    assert.match(html, /h-11/);
    assert.ok(buttonWithText(tree, 'Edit achievement 1'));
    assert.ok(buttonWithText(tree, 'Delete achievement 1'));
  });

  it('keeps the header control visible but disabled while cleanup is pending', () => {
    const tree = ProfileEvidenceSection(evidenceProps({ cleanupPending: true }));
    const add = buttonWithText(tree, 'Add an achievement');

    assert.ok(add);
    assert.equal(add.props.disabled, true);
    assert.equal(byDisplayName(tree, 'EmptyState')[0].props.action, undefined);
  });
});

describe('T-067 Perfil second column', () => {
  function sourcesAccordionProps(overrides = {}) {
    return {
      unlocked: true,
      lockReason: '',
      enabledSourcesCount: 1,
      totalSourcesCount: sources.length,
      repository: storage(),
      onCapture: () => {},
      onGoToDocuments: () => {},
      ...overrides,
    };
  }

  function renderSourcesAccordion(overrides = {}, openSections = ['fontes']) {
    return renderToStaticMarkup(React.createElement(
      Accordion,
      { type: 'multiple', variant: 'card', value: openSections },
      React.createElement(ProfileSourcesAccordion, sourcesAccordionProps(overrides)),
    ));
  }

  it('renders the documents accordion as a card item in an independent side column', () => {
    const changes = [];
    const props = accordionProps({ onOpenSectionsChange: (sections) => changes.push(sections) });
    const tree = ProfileLibraryAccordions(props);
    const [accordion] = byDisplayName(tree, 'Accordion');

    assert.doesNotMatch(accordion.props.className, /lg:col-start-2/);
    assert.doesNotMatch(accordion.props.className, /lg:row-start-/);
    assert.equal(accordion.props.type, 'multiple');
    assert.equal(accordion.props.variant, 'card');

    const documents = collect(tree, (element) => element.type === ProfileDocumentsAccordion);
    const sourcesAccordions = collect(tree, (element) => element.type === ProfileSourcesAccordion);
    assert.equal(documents.length, 1);
    assert.equal(sourcesAccordions.length, 0, 'Fontes stays unmounted while discovery is paused (T-088)');

    accordion.props.onValueChange(['documentos']);
    assert.deepEqual(changes, [['documentos']]);

    const markup = renderToStaticMarkup(tree);
    assert.match(markup, /Resumes and cover letters/);
    assert.doesNotMatch(markup, /Job sources/);
    assert.equal((markup.match(/rounded-xl border border-hairline/g) ?? []).length, 1);
  });

  it('ignores the paused Fontes deep link and keeps the documents lock reason visible', () => {
    const state = emptyProfileState();
    const markup = renderToStaticMarkup(React.createElement(ProfileLibraryAccordions, accordionProps({
      journey: journeyFor(state),
      state,
      hasData: false,
      openSections: ['fontes'],
    })));

    assert.equal(triggerState(markup, 'Resumes and cover letters'), 'false');
    assert.equal(triggerState(markup, 'Job sources'), undefined);
    assert.match(markup, /id="documents-lock-reason"/);
    assert.doesNotMatch(markup, /id="sources-lock-reason"/);
    assert.match(markup, /Create profile/);
    assert.doesNotMatch(markup, /Go to Documents/);
    assert.doesNotMatch(markup, /Loading sources/);
    assert.doesNotMatch(markup, /aria-label="Documentos"/);
    assert.doesNotMatch(markup, /aria-label="Job sources"/);
  });

  it('keeps documents, analysis and text extraction wired and the maintained 11-source panel intact', () => {
    const props = accordionProps({ openSections: ['documentos'] });
    const markup = renderToStaticMarkup(React.createElement(ProfileLibraryAccordions, props));

    assert.match(markup, /1 saved document/);
    assert.match(markup, /Compare with a job/);
    assert.match(markup, /Paste a job description or choose a saved application\./);
    assert.match(markup, /Preview formatted resume/);
    assert.match(markup, /Edit document/);
    assert.doesNotMatch(markup, /Loading sources/);

    const sourcesMarkup = renderSourcesAccordion();
    assert.match(sourcesMarkup, /Loading sources…/);
    assert.match(sourcesMarkup, /Add a job from a listing/);
    assert.match(sourcesMarkup, /1 of 11 selected/);
    assert.equal(sources.length, 11);

    const accordionSource = readFileSync(new URL('../src/components/profile-sources-accordion.tsx', import.meta.url), 'utf8');
    assert.ok(accordionSource.includes('repository={repository}'));
    assert.ok(accordionSource.includes('sourcesAccordionLabel(enabledSourcesCount, totalSourcesCount)'));
  });

  it('routes the locked Fontes action back to Documentos without losing the section', () => {
    const markup = renderSourcesAccordion({
      unlocked: false,
      lockReason: 'Save a document first.',
      enabledSourcesCount: 0,
    }, []);

    assert.match(markup, /Go to Documents/);
    assert.match(markup, /Save a document first\./);
    const accordionSource = readFileSync(new URL('../src/components/profile-sources-accordion.tsx', import.meta.url), 'utf8');
    assert.ok(accordionSource.includes('onClick={onGoToDocuments}'));
    assert.ok(accordionSource.includes('id="sources-lock-reason"'));
  });
});
