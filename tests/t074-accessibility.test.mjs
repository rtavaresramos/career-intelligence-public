import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

register(new URL('./tsx-loader.mjs', import.meta.url));

const { Accordion, Banner } = await import('@personal-platform/ui');
const {
  documentsAccordionLabel,
  ProfileDocumentsAccordion,
} = await import('../src/components/profile-documents-accordion.tsx');
const {
  ProfileSourcesAccordion,
  sourcesAccordionLabel,
} = await import('../src/components/profile-sources-accordion.tsx');
const { emptyProfileState, profileState } = await import('./t067-fixtures.mjs');

function renderDocuments(state) {
  const props = {
    unlocked: true,
    lockReason: '',
    state,
    busy: false,
    hasProfileData: true,
    canAnalyze: true,
    onEditProfile: () => {},
    onOpenDocumentModal: () => {},
    onCompareDocuments: () => {},
    onActivate: () => {},
  };
  return renderToStaticMarkup(
    React.createElement(
      Accordion,
      { type: 'multiple', variant: 'card', value: [] },
      React.createElement(ProfileDocumentsAccordion, props),
    ),
  );
}

function renderSources(enabledSourcesCount, totalSourcesCount) {
  const props = {
    unlocked: true,
    lockReason: '',
    enabledSourcesCount,
    totalSourcesCount,
    repository: {
      listSourcePreferences: async () => ({}),
      setSourcePreference: async () => {},
    },
    onCapture: () => {},
    onGoToDocuments: () => {},
  };
  return renderToStaticMarkup(
    React.createElement(
      Accordion,
      { type: 'multiple', variant: 'card', value: [] },
      React.createElement(ProfileSourcesAccordion, props),
    ),
  );
}

describe('T-074 accessible error and accordion names', () => {
  it('uses a danger Banner with alert semantics and visible focus for the form error', () => {
    const source = readFileSync(
      new URL('../src/components/curriculum-analysis.tsx', import.meta.url),
      'utf8',
    );
    assert.ok(source.includes('<Banner'), 'form error must render a Banner');
    assert.ok(source.includes('variant="danger"'));
    assert.ok(source.includes('role="alert"'));
    assert.ok(source.includes('tabIndex={-1}'));
    assert.ok(source.includes('ref={errorSummary}'));
    assert.ok(source.includes('dismissible={false}'));
    assert.ok(source.includes('focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'));
    assert.ok(source.includes('{formError.message}'));
    assert.ok(!source.includes('<div ref={errorSummary}'), 'old invisible alert must be gone');

    const markup = renderToStaticMarkup(React.createElement(Banner, {
      variant: 'danger',
      role: 'alert',
      'aria-live': 'assertive',
      tabIndex: -1,
      dismissible: false,
      className: 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
    }, 'Escolha uma versão salva ou cole o texto do currículo ou da carta.'));
    assert.match(markup, /role="alert"/);
    assert.doesNotMatch(markup, /role="status"/);
    assert.match(markup, /tabindex="-1"/);
    assert.match(markup, /border-destructive\/25/);
    assert.match(markup, /bg-destructive\/10/);
    assert.match(markup, /focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring/);
    assert.doesNotMatch(markup, /Dispensar banner/);
    assert.match(markup, /Escolha uma versão salva/);
  });

  it('names Resumes and cover letters explicitly for empty, one and many documents', () => {
    assert.equal(
      documentsAccordionLabel(0),
      'Resumes and cover letters — No documents. Manage the documents you use to apply',
    );
    assert.equal(
      documentsAccordionLabel(1),
      'Resumes and cover letters — 1 saved document. Manage the documents you use to apply',
    );
    assert.equal(
      documentsAccordionLabel(2),
      'Resumes and cover letters — 2 saved documents. Manage the documents you use to apply',
    );

    assert.match(
      renderDocuments(emptyProfileState()),
      /aria-label="Resumes and cover letters — No documents\. Manage the documents you use to apply"/,
    );

    const one = profileState();
    const oneMarkup = renderDocuments(one);
    assert.match(
      oneMarkup,
      /aria-label="Resumes and cover letters — 1 saved document\. Manage the documents you use to apply"/,
    );
    assert.match(oneMarkup, /1 saved document/);

    const many = {
      ...one,
      documents: [
        ...one.documents,
        { ...one.documents[0], id: 'doc-2', kind: 'letter', title: 'Carta sintética' },
      ],
      activeDocuments: { cv: 'doc-1', letter: 'doc-2' },
    };
    assert.match(
      renderDocuments(many),
      /aria-label="Resumes and cover letters — 2 saved documents\. Manage the documents you use to apply"/,
    );
  });

  it('names Job sources with the real enabled and total counts', () => {
    assert.equal(sourcesAccordionLabel(11, 11), 'Job sources — 11 of 11 selected');
    assert.equal(sourcesAccordionLabel(0, 11), 'Job sources — 0 of 11 selected');
    assert.match(
      renderSources(11, 11),
      /aria-label="Job sources — 11 of 11 selected"/,
    );
    assert.match(
      renderSources(0, 11),
      /aria-label="Job sources — 0 of 11 selected"/,
    );
  });
});
