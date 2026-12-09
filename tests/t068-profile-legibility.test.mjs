import assert from 'node:assert/strict';
import { register } from 'node:module';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

register(new URL('./tsx-loader.mjs', import.meta.url));

const { Accordion } = await import('@personal-platform/ui');
const { ProfileDocumentsAccordion } = await import('../src/components/profile-documents-accordion.tsx');
const { ProfileLibraryAccordions } = await import('../src/components/profile-library-accordions.tsx');
const { ProfileLibraryGrid } = await import('../src/components/profile-library-grid.tsx');
const { SourcesPanelView, sourceSwitchLabel } = await import('../src/components/sources-panel.tsx');
const {
  accordionProps,
  collect,
  profileState,
  sources,
  viewProps,
} = await import('./t067-fixtures.mjs');

const MODE_META = {
  'API/Feed oficial': {
    label: 'Official integration',
    hint: 'Available via official API or feed',
  },
  'Agregador/Alerta autorizado': {
    label: 'Authorized aggregator or alert',
    hint: 'Authorized access via aggregator or alert',
  },
  'Importação assistida': {
    label: 'Assisted import',
    hint: 'Review listings on this source',
  },
};

describe('T-068 Perfil legibility', () => {
  it('shows assisted import guidance without an in-app search button', () => {
    const tree = SourcesPanelView({
      ...viewProps(),
      prompt: React.createElement('p', null, 'Copy import prompt'),
    });
    const markup = renderToStaticMarkup(tree);
    assert.match(markup, /Copy import prompt/);
    assert.doesNotMatch(markup, /Search jobs now/);
  });

  it('keeps columns independent without forced row alignment and preserves DOM order', () => {
    const tree = ProfileLibraryGrid({
      summary: React.createElement('div', { id: 'summary' }, 'summary'),
      evidence: React.createElement('div', { id: 'evidence' }, 'evidence'),
      suggestions: React.createElement('div', { id: 'suggestions' }, 'suggestions'),
      progress: React.createElement('div', { id: 'progress' }, 'progress'),
      accordions: React.createElement('div', { id: 'accordions' }, 'accordions'),
    });
    const markup = renderToStaticMarkup(tree);
    assert.doesNotMatch(markup, /lg:row-start-/);
    assert.doesNotMatch(markup, /lg:col-start-/);
    assert.match(markup, /lg:grid-cols-\[minmax\(0,1fr\)_clamp\(320px,28%,420px\)\]/);

    const [grid] = collect(tree, (node) => node.props?.className?.includes('lg:grid-cols-[minmax(0,1fr)_clamp(320px,28%,420px)]'));
    const columns = React.Children.toArray(grid.props.children);
    assert.equal(columns.length, 2);
    const mainIds = React.Children.toArray(columns[0].props.children).map((child) => child.props.id);
    const sideIds = React.Children.toArray(columns[1].props.children).map((child) => child.props.id);
    assert.deepEqual(mainIds, ['summary', 'evidence', 'suggestions']);
    assert.deepEqual(sideIds, ['progress', 'accordions']);
  });

  it('keeps the Documents hint visible and wired to accordion state handlers', () => {
    const state = profileState();
    const documents = {
      unlocked: true, lockReason: '', state, busy: false, hasProfileData: true,
      canAnalyze: true, onEditProfile: () => {}, onOpenDocumentModal: () => {}, onCompareDocuments: () => {}, onActivate: () => {},
    };
    const closed = renderToStaticMarkup(
      React.createElement(
        Accordion,
        { type: 'multiple', variant: 'card', value: [] },
        React.createElement(ProfileDocumentsAccordion, documents),
      ),
    );
    assert.match(closed, /Manage the documents you use to apply/);
    assert.match(closed, /1 saved document/);
    assert.match(closed.split('<button').find((part) => part.includes('profile-trigger-documentos')) ?? '', /aria-expanded="false"/);

    const open = renderToStaticMarkup(
      React.createElement(
        Accordion,
        { type: 'multiple', variant: 'card', value: ['documentos'] },
        React.createElement(ProfileDocumentsAccordion, documents),
      ),
    );
    assert.match(open.split('<button').find((part) => part.includes('profile-trigger-documentos')) ?? '', /aria-expanded="true"/);
    assert.match(open, /Manage the documents you use to apply/);

    const changes = [];
    const tree = ProfileLibraryAccordions(accordionProps({
      openSections: [],
      onOpenSectionsChange: (sections) => changes.push(sections),
    }));
    const [accordion] = collect(tree, (node) => node.type?.displayName === 'Accordion');
    accordion.props.onValueChange(['documentos']);
    assert.deepEqual(changes, [['documentos']]);

    const [documentsAccordion] = collect(tree, (node) => node.type === ProfileDocumentsAccordion);
    assert.equal(documentsAccordion.props.unlocked, true);
  });

  it('puts the origin chip on row 1 and the hint plus switch on row 2 for all 11 items', () => {
    const tree = SourcesPanelView(viewProps());
    const items = collect(tree, (node) => node.type === 'li');
    assert.equal(items.length, 11);

    for (const [index, item] of items.entries()) {
      const source = sources[index];
      const meta = MODE_META[source.mode];
      const [nameRow, hintRow] = React.Children.toArray(item.props.children);
      assert.ok(nameRow && hintRow, `missing two rows for ${source.id}`);

      const labels = collect(nameRow, (node) => node.type === 'label');
      assert.equal(labels.length, 1, `row 1 must hold one label for ${source.id}`);
      assert.equal(labels[0].props.htmlFor, `source-${source.id}`);
      assert.equal(React.Children.toArray(labels[0].props.children).join(''), source.name);

      const nameBadges = collect(nameRow, (node) => node.type?.displayName === 'Badge');
      assert.equal(nameBadges.length, 1, `row 1 must hold one badge for ${source.id}`);
      assert.equal(nameBadges[0].props.id, `source-origin-${source.id}`);
      assert.equal(React.Children.toArray(nameBadges[0].props.children).join(''), meta.label);
      assert.equal(collect(nameRow, (node) => node.type?.displayName === 'Switch').length, 0, `switch must not be on row 1 for ${source.id}`);
      assert.equal(collect(nameRow, (node) => node.props?.id === `source-mode-${source.id}`).length, 0);

      const switches = collect(hintRow, (node) => node.type?.displayName === 'Switch');
      assert.equal(switches.length, 1, `row 2 must hold one switch for ${source.id}`);
      assert.equal(switches[0].props.id, `source-${source.id}`);
      assert.equal(collect(hintRow, (node) => node.type?.displayName === 'Badge').length, 0, `badge must not be on row 2 for ${source.id}`);

      const hint = collect(hintRow, (node) => node.props?.id === `source-mode-${source.id}`);
      assert.equal(hint.length, 1, `row 2 must hold the hint for ${source.id}`);
      assert.equal(React.Children.toArray(hint[0].props.children).join(''), meta.hint);
      assert.match(hint[0].props.className, /min-w-0/);
      assert.match(hint[0].props.className, /flex-1/);
      assert.match(hint[0].props.className, /overflow-wrap:anywhere/);
    }
  });

  it('keeps row 1 before row 2 before the error alert, with focus wiring intact', () => {
    const failedId = sources[0].id;
    const markup = renderToStaticMarkup(SourcesPanelView(viewProps({ errors: { [failedId]: true } })));
    const needles = [
      `>${sources[0].name}<`,
      `id="source-origin-${failedId}"`,
      `id="source-mode-${failedId}"`,
      'role="alert"',
    ];
    const positions = needles.map((needle) => markup.indexOf(needle));
    assert.ok(positions.every((position) => position >= 0), 'all markers must render');
    assert.deepEqual(positions, [...positions].sort((a, b) => a - b));

    const tree = SourcesPanelView(viewProps({ errors: { [failedId]: true } }));
    const item = collect(tree, (node) => node.type === 'li')[0];
    const [nameRow, hintRow, alert] = React.Children.toArray(item.props.children);
    assert.equal(collect(nameRow, (node) => node.type?.displayName === 'Switch').length, 0);
    assert.equal(collect(hintRow, (node) => node.type?.displayName === 'Badge').length, 0);
    assert.equal(alert.props.role, 'alert');
    assert.equal(alert.props.tabIndex, -1);
    assert.match(renderToStaticMarkup(alert), /Could not save preference\. Try again\./);
  });

  it('announces source origin through switch descriptors and keeps name-chip-switch handlers', () => {
    const toggles = [];
    const tree = SourcesPanelView(viewProps({ onToggle: (id, enabled) => toggles.push([id, enabled]) }));
    const switches = collect(tree, (node) => node.type?.displayName === 'Switch');
    const badges = collect(tree, (node) => node.type?.displayName === 'Badge');

    assert.equal(switches.length, 11);
    switches.forEach((element, index) => element.props.onCheckedChange(index % 2 === 0));
    assert.deepEqual(toggles, sources.map((source, index) => [source.id, index % 2 === 0]));

    for (const source of sources) {
      const meta = MODE_META[source.mode];
      const sw = switches.find((node) => node.props['aria-label'] === sourceSwitchLabel(source.name, true));
      assert.ok(sw, `missing switch for ${source.id}`);
      assert.equal(sw.props.type, 'button');
      assert.equal(sw.props['aria-describedby'], `source-origin-${source.id} source-mode-${source.id}`);
      assert.doesNotMatch(sw.props['aria-label'], /Assisted import|Official integration|Authorized aggregator/);

      const originBadge = badges.find((node) => node.props.id === `source-origin-${source.id}`);
      assert.ok(originBadge, `missing origin badge for ${source.id}`);
      assert.equal(React.Children.toArray(originBadge.props.children).join(''), meta.label);

      const markup = renderToStaticMarkup(SourcesPanelView(viewProps()));
      const describedBy = markup.match(new RegExp(`aria-label="${sourceSwitchLabel(source.name, true)}"[\\s\\S]*?aria-describedby="([^"]+)"`))
        ?? markup.match(new RegExp(`aria-describedby="([^"]+)"[\\s\\S]*?aria-label="${sourceSwitchLabel(source.name, true)}"`));
      assert.ok(describedBy, `missing describedby for ${source.id}`);
      const ids = describedBy[1].split(/\s+/);
      assert.ok(ids.includes(`source-origin-${source.id}`));
      assert.ok(ids.includes(`source-mode-${source.id}`));
      assert.match(markup, new RegExp(`id="source-origin-${source.id}"[\\s\\S]*?>${meta.label}<`));
      assert.match(markup, new RegExp(`id="source-mode-${source.id}"[\\s\\S]*?>${meta.hint}<`));
    }
  });
});
