import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

register(new URL('./tsx-loader.mjs', import.meta.url));

const { OverviewView } = await import('../src/components/overview-view.tsx');
const { AppViewSwitch } = await import('../src/components/app-view-switch.tsx');
const { aliasRedirectForRoute, tabForRoute } = await import('../src/domain/career-routes.ts');
const { emptyProfileState } = await import('../src/domain/profile.ts');
const { evaluateOnboardingJourney } = await import('../src/domain/onboarding-journey.ts');

function source(relativePath) {
  return readFileSync(new URL(relativePath, import.meta.url), 'utf8');
}

function render(Component, props = {}) {
  return renderToStaticMarkup(React.createElement(Component, props));
}

function textNodes(html) {
  return [...html.matchAll(/>([^<>]+)</g)].map((match) => match[1].trim()).filter(Boolean).join(' ');
}

const VISUAL_ORDER = [
  'Applications in progress',
  'To review',
  'Applications submitted',
  'Status changes',
  'Application stages',
  'Upcoming decisions',
  'Recent activity',
  'Documents',
];

describe('T-070 Overview: largura da casca', () => {
  it('remove o confinamento max-w-3xl e ocupa toda a largura disponível', () => {
    const html = render(OverviewView);
    const src = source('../src/components/overview-view.tsx');
    const mainTag = html.match(/<main[^>]*>/)?.[0] ?? '';

    assert.doesNotMatch(src, /max-w-3xl/);
    assert.doesNotMatch(mainTag, /max-w-/);
    assert.match(mainTag, /\bw-full\b/);
    assert.match(mainTag, /min-w-0/);
    assert.equal((html.match(/<main\b/g) ?? []).length, 1);
  });
});

describe('T-070 Overview: largura', () => {
  it('mantém a casca sem confinamento', () => {
    const html = render(OverviewView);
    const mainTag = html.match(/<main[^>]*>/)?.[0] ?? '';
    assert.doesNotMatch(mainTag, /max-w-/);
    assert.match(mainTag, /\bw-full\b/);
  });
});

describe('T-070 Overview: grid do desktop e ordem visual', () => {
  it('preenche pelo menos duas colunas em lg+ sem alterar a ordem do DOM', () => {
    const html = render(OverviewView);
    const src = source('../src/components/overview-view.tsx');

    assert.match(src, /grid-cols-1[^"']*lg:grid-cols-3/);
    assert.match(src, /grid-cols-1[^"']*lg:grid-cols-2/);
    assert.match(src, /grid grid-cols-2 gap-x-3 gap-y-4/);
    assert.doesNotMatch(src, /xl:grid-cols-8/);
    assert.doesNotMatch(src, /sm:grid-cols-4/);
    assert.doesNotMatch(src, /lg:grid-cols-4/);
    assert.match(src, /text-xs text-muted-foreground text-pretty/);
    assert.doesNotMatch(src, /text-xs text-muted-foreground \[overflow-wrap:anywhere\]/);
    assert.match(src, /<CardDescription className="text-pretty">Breakdown by stage/);

    const positions = VISUAL_ORDER.map((label) => {
      const index = html.indexOf(label);
      assert.ok(index >= 0, `rótulo ausente: ${label}`);
      return index;
    });
    assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
  });

  it('mantém uma coluna no mobile e a acessibilidade aprovada', () => {
    const html = render(OverviewView);
    const src = source('../src/components/overview-view.tsx');
    const text = textNodes(html);
    const loadingHtml = render(OverviewView, { loading: true });
    const decorativeIcons = [...loadingHtml.matchAll(/<svg\b[^>]*aria-hidden="true"[^>]*>/g)].map(
      (match) => match[0],
    );

    assert.match(src, /grid grid-cols-1\b/);
    assert.equal(decorativeIcons.length, 1);
    assert.match(decorativeIcons[0], /class="lucide lucide-info size-4 shrink-0"/);
    assert.equal((loadingHtml.match(/aria-hidden="true"/g) ?? []).length, 1);
    assert.ok((src.match(/<Card\b[^>]*radius="md"/g) ?? []).length >= 6);
    assert.match(html, /<main id="main-content"[^>]*tabindex="-1"/);
  });
});

describe('T-070 Overview: não regressão e limites', () => {
  it('preserva rota canônica, aba/default e redirecionamentos', () => {
    const journey = evaluateOnboardingJourney({
      profileState: emptyProfileState(),
      enabledSourcesCount: 1,
      applicationsCount: 0,
      mode: 'personal',
    });
    const html = render(AppViewSwitch, { route: '#/visao-geral', journey });

    assert.equal((html.match(/<main\b/g) ?? []).length, 1);
    assert.match(html, /aria-labelledby="overview-title"/);
    assert.doesNotMatch(html, /aria-label="Applications"/);
    assert.equal(tabForRoute('#/visao-geral'), 'overview');
    assert.equal(aliasRedirectForRoute('#/'), null);
    assert.equal(journey.defaultRoute, '#/visao-geral');
    assert.ok(source('../src/components/app-view-switch.tsx').includes('route === OVERVIEW_ROUTE'));
  });

  it('mantém todos os arquivos alterados dentro do limite de linhas', () => {
    for (const file of [
      '../src/components/overview-view.tsx',
      '../tests/t069-overview-skeleton.test.mjs',
      '../tests/t070-overview-grid.test.mjs',
    ]) {
      const lines = source(file).trimEnd().split('\n').length;
      assert.ok(lines <= 350, `${file} tem ${lines} linhas`);
    }
  });
});
