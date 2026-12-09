import assert from 'node:assert/strict';
import { register } from 'node:module';
import { describe, it } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';

register(new URL('./tsx-loader.mjs', import.meta.url));

const { DocumentsListSection } = await import('../src/components/documents-list-section.tsx');
const { ProfileCompletionCard } = await import('../src/components/profile-completion-card.tsx');
const { ProfileDocumentsAccordion } = await import('../src/components/profile-documents-accordion.tsx');
const { ProfileEvidenceSection } = await import('../src/components/profile-evidence-section.tsx');
const { ProfileLibraryAccordions } = await import('../src/components/profile-library-accordions.tsx');
const { ProfileLibraryGrid } = await import('../src/components/profile-library-grid.tsx');
const {
  accordionProps,
  byDisplayName,
  collect,
  journeyFor,
  profileState,
  textOf,
} = await import('./t067-fixtures.mjs');

describe('T-067 single Add control and mobile DOM order', () => {
  it('offers only one Add control and a View achievements shortcut in the complete state', () => {
    const state = profileState({ evidence: [] });
    const journey = journeyFor(state);
    const completionMarkup = renderToStaticMarkup(ProfileCompletionCard({
      journey,
      profileState: state,
      hasData: true,
      cleanupPending: false,
      onCreateProfile: () => {},
      onViewEvidence: () => {},
      onNavigate: () => {},
    }));
    const evidenceMarkup = renderToStaticMarkup(ProfileEvidenceSection({
      evidence: [],
      busy: false,
      cleanupPending: false,
      onAdd: () => {},
      onEdit: () => {},
      onRequestDelete: () => {},
    }));
    assert.equal((completionMarkup.match(/Add an achievement/g) ?? []).length, 0);
    assert.equal((evidenceMarkup.match(/Add an achievement/g) ?? []).length, 1);
    assert.match(completionMarkup, /View achievements/);

    let focused = 0;
    const tree = ProfileCompletionCard({
      journey,
      profileState: state,
      hasData: true,
      cleanupPending: false,
      onCreateProfile: () => {},
      onViewEvidence: () => { focused += 1; },
      onNavigate: () => {},
    });
    const [shortcut] = byDisplayName(tree, 'Button')
      .filter((element) => textOf(element).includes('View achievements'));
    shortcut.props.onClick();
    assert.equal(focused, 1);
  });

  it('orders mobile DOM as summary, achievements, suggestions, progress, accordions', () => {
    const markup = renderToStaticMarkup(ProfileLibraryGrid({
      summary: 'RESUMO',
      evidence: 'CONQUISTAS',
      suggestions: 'SUGESTOES',
      progress: 'PROGRESSO',
      accordions: 'ACORDIONS',
    }));
    const positions = ['RESUMO', 'CONQUISTAS', 'SUGESTOES', 'PROGRESSO', 'ACORDIONS']
      .map((marker) => markup.indexOf(marker));
    assert.ok(positions.every((position) => position >= 0));
    assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
    assert.match(markup, /lg:grid-cols-\[minmax\(0,1fr\)_clamp\(320px,28%,420px\)\]/);
    assert.doesNotMatch(markup, /lg:row-start-/);
    assert.match(markup, /PROGRESSO/);
  });

  it('uses lightweight document cards with a bordered action area', () => {
    const tree = DocumentsListSection({
      state: profileState({ activeDocuments: { cv: null, letter: null } }),
      busy: false,
      onOpenDocumentModal: () => {},
      onActivate: () => {},
    });
    assert.equal(byDisplayName(tree, 'Card').length, 0);
    const markup = renderToStaticMarkup(tree);
    assert.match(markup, /border-t border-hairline/);
    assert.match(markup, /Preview formatted resume/);
    assert.match(markup, /Edit document/);
    assert.match(markup, /Set as default/);
  });

  it('keeps both accordions wired to the profile callbacks', () => {
    const changes = [];
    const tree = ProfileLibraryAccordions(accordionProps({
      onOpenSectionsChange: (sections) => changes.push(sections),
    }));
    const [documents] = collect(tree, (element) => element.type === ProfileDocumentsAccordion);
    assert.equal(documents.props.unlocked, true);
    tree.props.onValueChange(['documentos']);
    assert.deepEqual(changes, [['documentos']]);
  });
});
