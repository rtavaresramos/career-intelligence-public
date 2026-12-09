import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

register(new URL('./tsx-loader.mjs', import.meta.url));

const { BoardSearchSources } = await import('../src/components/board-search-sources.tsx');
const { createDiscovery } = await import('../server/discovery.mjs');
const { loadTechmapAdapters } = await import('../server/techmap-jobs.mjs');

function source(path) {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

function render(repository) {
  return renderToStaticMarkup(React.createElement(BoardSearchSources, { repository }));
}

describe('T-076 board search execution', () => {
  it('renders the execution button on the board and disappears without a search API', () => {
    const markup = render({ searchJobSources: async () => [] });
    assert.match(markup, /Search jobs now/);
    assert.doesNotMatch(markup, /#\/perfil/);
    assert.match(render({}), /Import from LinkedIn/);
  });

  it('blocks concurrent runs and reports new jobs, partial failures and missing sources accessibly', () => {
    const component = source('../src/components/board-search-sources.tsx');
    assert.ok(component.includes('if (inFlight.current || !repository.searchJobSources) return;'));
    assert.ok(component.includes('inFlight.current = true;'));
    assert.ok(component.includes('disabled={pending}'));
    assert.ok(component.includes("status === 'failed' || status === 'partial'"));
    assert.ok(component.includes('results.reduce((total, result) => total + result.added, 0)'));
    assert.ok(component.includes('Incomplete search in'));
    assert.ok(component.includes('No configured source was available to search now.'));
    assert.ok(component.includes('role="status"'));
    assert.ok(component.includes('onJobsDiscovered?.()'));
    assert.ok(component.includes('finally'));
  });

  it('stays unmounted in the board view while discovery is paused', () => {
    const switchSource = source('../src/components/app-view-switch.tsx');
    const board = source('../src/components/job-board.tsx');
    const app = source('../src/app.tsx');
    assert.ok(!switchSource.includes('BoardSearchSources'), 'T-088 paused the board search entry point');
    assert.ok(!board.includes('{sourceSearch}'));
    assert.ok(!app.includes('onJobsDiscovered'));
    assert.ok(!switchSource.includes('Buscar vagas nas fontes'));
  });

  it('runs the saved profile through the BFF and prefers target roles in the adapter', async () => {
    const bff = source('../server/bff.mjs');
    assert.ok(bff.includes('const profile = repository.profiles.read().profile;'));
    assert.ok(bff.includes('searchDiscovery?.run(profile)'));
    assert.ok(bff.includes('results: [...searchResults, ...boardResults]'));

    const requested = [];
    const adapters = loadTechmapAdapters({
      CAREER_INTELLIGENCE_TECHMAP_KEY: 'fixture',
      CAREER_INTELLIGENCE_TECHMAP_TITLE: 'Fallback role',
    }, async (target) => {
      requested.push(new URL(target).searchParams.get('title'));
      return { result: [] };
    });
    const discovery = createDiscovery({
      adapters,
      repository: { listSourcePreferences: () => ({}), createDiscoveredApplication: () => true },
    });
    const result = await discovery.run({
      targetRoles: ['  ', 'Data Engineer', 'Backend Engineer'],
      targetRole: 'Product Manager',
    });
    assert.deepEqual(requested, ['Data Engineer', 'Data Engineer', 'Data Engineer', 'Data Engineer']);
    assert.deepEqual(result.map(({ added }) => added), [0, 0, 0, 0]);
  });

  it('keeps coverage honest and preserves the touched files within 350 lines', () => {
    const jobSources = JSON.parse(source('../src/domain/job-sources.json'));
    const techmap = source('../server/techmap-jobs.mjs');
    for (const id of ['linkedin', 'xing', 'stepstone', 'wellfound']) {
      assert.ok(jobSources.some((item) => item.id === id), `${id} must be declared as a source`);
      assert.ok(techmap.includes(`'${id}'`), `${id} must be queried by the adapter`);
    }
    for (const id of ['indeed', 'glassdoor']) {
      assert.ok(!techmap.includes(`'${id}'`), `${id} must not be advertised as an automated source`);
    }
    for (const path of [
      '../src/components/board-search-sources.tsx',
      '../src/components/app-view-switch.tsx',
      '../src/components/job-board.tsx',
      '../src/adapters/http-storage.ts',
      '../server/bff.mjs',
      '../server/json-body.mjs',
      '../server/techmap-jobs.mjs',
    ]) {
      assert.ok(source(path).trimEnd().split('\n').length <= 350, `${path} exceeds 350 lines`);
    }
  });
});
