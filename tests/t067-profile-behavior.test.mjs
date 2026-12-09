import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

register(new URL('./tsx-loader.mjs', import.meta.url));

const {
  focusEvidenceSection,
  focusProfileSection,
  PROFILE_EVIDENCE_SECTION_ID,
  PROFILE_SECTION_TRIGGER_ID,
} = await import('../src/components/profile-section-focus.ts');
const {
  persistSourcePreference,
  sourceSwitchLabel,
  SourcesPanelView,
} = await import('../src/components/sources-panel.tsx');
const { Accordion } = await import('@personal-platform/ui');
const { ProfileEvidenceSection } = await import('../src/components/profile-evidence-section.tsx');
const { ProfileLibraryAccordions } = await import('../src/components/profile-library-accordions.tsx');
const { ProfileSourcesAccordion } = await import('../src/components/profile-sources-accordion.tsx');
const {
  accordionProps,
  collect,
  emptyProfileState,
  fakeDocument,
  journeyFor,
  sources,
  viewProps,
} = await import('./t067-fixtures.mjs');

describe('T-067 deep links focus and scroll the target trigger', () => {
  for (const section of ['fontes', 'documentos']) {
    it(`focuses the ${section} trigger with block nearest`, () => {
      const id = PROFILE_SECTION_TRIGGER_ID[section];
      const { doc, elements } = fakeDocument([id]);

      assert.equal(focusProfileSection(section, doc), true);
      assert.equal(doc.activeElement?.id, id);
      assert.deepEqual(elements.get(id).scrollCalls, [{ block: 'nearest' }]);
    });
  }

  it('adjusts the document scroll when the trigger is still clipped after scrollIntoView', () => {
    const id = PROFILE_SECTION_TRIGGER_ID.fontes;
    const scrolls = [];
    const element = {
      focus() {},
      scrollIntoView() {},
      getBoundingClientRect: () => ({ top: 815, bottom: 867 }),
    };
    const { doc, elements } = fakeDocument([id]);
    elements.set(id, element);
    doc.defaultView = { innerHeight: 844, scrollBy: (x, y) => scrolls.push([x, y]) };

    assert.equal(focusProfileSection('fontes', doc), true);
    assert.ok(scrolls.some(([, y]) => y > 0), 'document must reveal the clipped trigger');
  });

  it('leaves the current focus untouched when the target is not rendered yet', () => {
    const { doc } = fakeDocument([]);
    assert.equal(focusProfileSection('fontes', doc), false);
    assert.equal(doc.activeElement, null);
  });

  it('focuses the achievements section at the top', () => {
    const { doc, elements } = fakeDocument([PROFILE_EVIDENCE_SECTION_ID]);
    assert.equal(focusEvidenceSection(doc), true);
    assert.equal(doc.activeElement?.id, PROFILE_EVIDENCE_SECTION_ID);
    assert.deepEqual(elements.get(PROFILE_EVIDENCE_SECTION_ID).scrollCalls, [{ block: 'start' }]);
  });

  it('exposes stable ids on the documents trigger and on the achievements card', () => {
    const markup = renderToStaticMarkup(
      React.createElement(ProfileLibraryAccordions, accordionProps()),
    );
    assert.ok(markup.includes(`id="${PROFILE_SECTION_TRIGGER_ID.documentos}"`));
    assert.ok(!markup.includes(`id="${PROFILE_SECTION_TRIGGER_ID.fontes}"`), 'Fontes stays unmounted while discovery is paused');
    const sourcesMarkup = renderToStaticMarkup(
      React.createElement(
        Accordion,
        { type: 'multiple', variant: 'card', value: ['fontes'] },
        React.createElement(ProfileSourcesAccordion, {
          unlocked: true,
          lockReason: '',
          enabledSourcesCount: 1,
          totalSourcesCount: sources.length,
          repository: { listSourcePreferences: async () => ({}), setSourcePreference: async () => {} },
          onCapture: () => {},
          onGoToDocuments: () => {},
        }),
      ),
    );
    assert.ok(sourcesMarkup.includes(`id="${PROFILE_SECTION_TRIGGER_ID.fontes}"`));
    const evidence = renderToStaticMarkup(ProfileEvidenceSection({
      evidence: [],
      busy: false,
      cleanupPending: false,
      onAdd: () => {},
      onEdit: () => {},
      onRequestDelete: () => {},
    }));
    assert.ok(evidence.includes(`id="${PROFILE_EVIDENCE_SECTION_ID}"`));
  });

  it('keeps locked CTAs outside the collapsed content', () => {
    const state = emptyProfileState();
    const markup = renderToStaticMarkup(
      React.createElement(ProfileLibraryAccordions, accordionProps({
        state,
        journey: journeyFor(state, 0),
        hasData: false,
        openSections: [],
      })),
    );
    assert.match(markup, /aria-expanded="false"/);
    assert.match(markup, /Create profile/);
    assert.doesNotMatch(markup, /Go to Documents/, 'the paused Fontes accordion is not mounted');
    assert.doesNotMatch(markup, /Loading sources/);

    const lockedSources = renderToStaticMarkup(
      React.createElement(
        Accordion,
        { type: 'multiple', variant: 'card', value: [] },
        React.createElement(ProfileSourcesAccordion, {
          unlocked: false,
          lockReason: 'Save a document first.',
          enabledSourcesCount: 0,
          totalSourcesCount: sources.length,
          repository: { listSourcePreferences: async () => ({}), setSourcePreference: async () => {} },
          onCapture: () => {},
          onGoToDocuments: () => {},
        }),
      ),
    );
    assert.match(lockedSources, /Go to Documents/);
    assert.match(lockedSources, /Save a document first\./);
  });
});

describe('T-067 source switches behave with action-prefixed names', () => {
  it('names all 11 switches as Enable/Disable source and reflects the checked state', () => {
    const markup = renderToStaticMarkup(SourcesPanelView(viewProps()));
    assert.equal((markup.match(/role="switch"/g) ?? []).length, 11);
    for (const source of sources) {
      assert.ok(markup.includes(`aria-label="Disable source ${source.name}"`));
      assert.ok(markup.includes('aria-checked="true"'));
    }
    const off = sources.find((source) => source.id === 'linkedin');
    const disabledMarkup = renderToStaticMarkup(SourcesPanelView(viewProps({
      preferences: { [off.id]: false },
    })));
    assert.ok(disabledMarkup.includes(`aria-label="Enable source ${off.name}"`));
    assert.ok(disabledMarkup.includes('aria-checked="false"'));
    assert.equal(sourceSwitchLabel('Xing', false), 'Enable source Xing');
    assert.equal(sourceSwitchLabel('Xing', true), 'Disable source Xing');
  });

  it('forwards a real onCheckedChange click from every rendered switch', () => {
    const clicks = [];
    const tree = SourcesPanelView(viewProps({
      onToggle: (id, enabled) => clicks.push([id, enabled]),
    }));
    const switches = collect(tree, (element) => element.type?.displayName === 'Switch');
    assert.equal(switches.length, 11);
    switches.forEach((element, index) => element.props.onCheckedChange(index % 2 === 0));
    assert.deepEqual(clicks, sources.map((source, index) => [source.id, index % 2 === 0]));
  });

  it('persists an enabled toggle and reverts a failed one with an alert region', async () => {
    const calls = [];
    const failures = [];
    let preferences = Object.fromEntries(sources.map((source) => [source.id, false]));
    let pending = {};
    let errors = {};
    const repository = {
      setSourcePreference: async (id, enabled) => {
        calls.push([id, enabled]);
        if (id === 'xing') throw new Error('gravação bloqueada');
      },
      listSourcePreferences: async () => ({}),
    };

    for (const source of sources) {
      const enabled = source.id !== 'xing';
      const previous = preferences[source.id] ?? true;
      const saved = await persistSourcePreference({
        repository,
        id: source.id,
        enabled,
        previous,
        onOptimistic: (value) => { preferences = { ...preferences, [source.id]: value }; },
        onPending: (value) => { pending = { ...pending, [source.id]: value }; },
        onFailure: () => {
          errors = { ...errors, [source.id]: true };
          failures.push(source.id);
        },
      });
      assert.equal(saved, source.id !== 'xing');
      assert.equal(pending[source.id], false);
    }

    assert.equal(calls.length, 11);
    assert.deepEqual(failures, ['xing']);
    assert.equal(preferences.xing, false, 'failed write must restore the previous value');
    assert.equal(errors.xing, true);

    const markup = renderToStaticMarkup(SourcesPanelView(viewProps({
      preferences,
      errors,
      pending,
    })));
    assert.match(markup, /role="alert"/);
    assert.match(markup, /Could not save preference\. Try again\./);
    assert.ok(markup.includes('aria-label="Enable source Xing"'));
    assert.doesNotMatch(markup, /role="status"/);
  });

  it('uses an alert region when loading fails', () => {
    const markup = renderToStaticMarkup(SourcesPanelView(viewProps({
      loading: false,
      loadFailed: true,
      preferences: undefined,
    })));
    assert.match(markup, /role="alert"/);
    assert.match(markup, /Could not load sources\./);
    assert.doesNotMatch(markup, /role="status"/);
  });

  it('keeps Fontes unmounted while discovery is paused and preserves the failure hook', () => {
    const changes = [];
    const tree = ProfileLibraryAccordions(accordionProps({
      openSections: ['documentos'],
      onOpenSectionsChange: (sections) => changes.push(sections),
    }));
    assert.equal(collect(tree, (element) => element.type === ProfileSourcesAccordion).length, 0);
    assert.deepEqual(changes, []);

    const accordionSource = readFileSync(new URL('../src/components/profile-sources-accordion.tsx', import.meta.url), 'utf8');
    assert.ok(accordionSource.includes('onError={onRequestOpen}'), 'the maintained accordion still forwards panel failures');
  });
});
