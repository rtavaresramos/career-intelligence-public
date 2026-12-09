import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

register(new URL('./tsx-loader.mjs', import.meta.url));

const { Accordion } = await import('@personal-platform/ui');
const {
  documentCountLabel,
  documentsAccordionLabel,
  ProfileDocumentsAccordion,
} = await import('../src/components/profile-documents-accordion.tsx');
const { profileState } = await import('./t067-fixtures.mjs');

function source(path) {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

function renderDocuments(state) {
  return renderToStaticMarkup(
    React.createElement(
      Accordion,
      { type: 'multiple', variant: 'card', value: ['documentos'] },
      React.createElement(ProfileDocumentsAccordion, {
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
      }),
    ),
  );
}

describe('T-077 document clarity and standalone comparison', () => {
  it('names the section and counts saved versions in singular and plural', () => {
    assert.equal(documentCountLabel(0), 'No documents');
    assert.equal(documentCountLabel(1), '1 saved document');
    assert.equal(documentCountLabel(3), '3 saved documents');
    assert.equal(
      documentsAccordionLabel(2),
      'Resumes and cover letters — 2 saved documents. Manage the documents you use to apply',
    );

    const markup = renderDocuments(profileState());
    assert.match(markup, /Resumes and cover letters/);
    assert.match(markup, /1 saved document/);
    assert.match(markup, /Manage the documents you use to apply/);
    assert.doesNotMatch(markup, /N salvos/);
  });

  it('explains the library and keeps the active-version and reading actions accessible', () => {
    const list = source('../src/components/documents-list-section.tsx');
    const markup = renderDocuments(profileState());
    assert.match(markup, /Add a resume or cover letter/);
    assert.match(markup, /Default/);
    assert.match(markup, /Your default documents are selected automatically when you prepare an application/);
    assert.match(markup, /Preview formatted resume/);
    assert.match(markup, /Edit document/);
    assert.match(markup, /aria-label="Edit document: Currículo sintético"/);
    assert.ok(list.includes("onOpenDocumentModal(item)"), "editing opens the document modal");
    assert.ok(!list.includes('Ver texto extraído'));
  });

  it('offers comparison as a separate action with standalone guidance', () => {
    const documents = source('../src/components/profile-documents-accordion.tsx');
    const markup = renderDocuments(profileState());
    assert.match(markup, /Paste a job description or choose a saved application/);
    assert.match(markup, />Compare with a job</);
    assert.ok(documents.includes('onClick={onCompareDocuments}'));
    assert.ok(!documents.includes('href="#/grader"'), 'comparison must not inherit a previous job');
    assert.equal((markup.match(/Compare with a job/g) ?? []).length, 1);
  });

  it('clears analysisJobId before navigating to the standalone grader', () => {
    const app = source('../src/app.tsx');
    const entry = app.indexOf('const compareDocuments = () => {');
    const block = app.slice(entry, app.indexOf('};', entry));
    assert.ok(block.includes("setAnalysisJobId('')"), 'the previous job link must be cleared');
    assert.ok(block.includes('window.location.hash = GRADER_ROUTE'));

    const switchSource = source('../src/components/app-view-switch.tsx');
    const library = source('../src/components/profile-library.tsx');
    const accordions = source('../src/components/profile-library-accordions.tsx');
    for (const [path, text] of Object.entries({ switchSource, library, accordions })) {
      assert.ok(text.includes('onCompareDocuments'), `${path} must forward the comparison callback`);
    }
  });

  it('preserves accessible names, focus, overlays and touched files within 350 lines', () => {
    const list = source('../src/components/documents-list-section.tsx');
    const documents = source('../src/components/profile-documents-accordion.tsx');
    assert.ok(list.includes('id={`active-version-${item.id}`}'));
    assert.ok(list.includes('tabIndex={-1}'));
    assert.ok(list.includes('<CurriculumPreview'));
    assert.ok(documents.includes('aria-describedby={unlocked ? undefined : \'documents-lock-reason\'}'));
    for (const path of [
      '../src/components/profile-documents-accordion.tsx',
      '../src/components/documents-list-section.tsx',
      '../src/components/profile-library.tsx',
      '../src/components/profile-library-accordions.tsx',
      '../src/app.tsx',
    ]) {
      assert.ok(source(path).trimEnd().split('\n').length <= 350, `${path} exceeds 350 lines`);
    }
  });
});
