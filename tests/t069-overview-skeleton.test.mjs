import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

register(new URL('./tsx-loader.mjs', import.meta.url));

const { OverviewView } = await import('../src/components/overview-view.tsx');
const { AppViewSwitch } = await import('../src/components/app-view-switch.tsx');
const { focusRouteMain } = await import('../src/hooks/use-route-focus.ts');
const { aliasRedirectForRoute, tabForRoute } = await import('../src/domain/career-routes.ts');
const { emptyProfileState } = await import('../src/domain/profile.ts');
const { evaluateOnboardingJourney } = await import('../src/domain/onboarding-journey.ts');

function source(relativePath) {
  return readFileSync(new URL(relativePath, import.meta.url), 'utf8');
}

function render(Component, props = {}) {
  return renderToStaticMarkup(React.createElement(Component, props));
}

describe('T-069 Overview: métricas reais', () => {
  it('mostra os rótulos previstos no brief', () => {
    const html = render(OverviewView);
    for (const label of ['Applications in progress', 'To review', 'Applications submitted', 'Status changes', 'Application stages', 'Documents', 'Saved analyses']) {
      assert.ok(html.includes(label), `rótulo ausente: ${label}`);
    }
  });

  it('mantém um único main focável', () => {
    const html = render(OverviewView);
    assert.equal((html.match(/<main\b/g) ?? []).length, 1);
    assert.match(html, /<main id="main-content"[^>]*tabindex="-1"/);
  });

  it('renderiza métricas na rota canônica', () => {
    const journey = evaluateOnboardingJourney({
      profileState: emptyProfileState(),
      enabledSourcesCount: 1,
      applicationsCount: 0,
      mode: 'personal',
    });
    const html = render(AppViewSwitch, { route: '#/visao-geral', journey });
    assert.equal((html.match(/<main\b/g) ?? []).length, 1);
    assert.match(html, /Applications in progress/);
    assert.equal(tabForRoute('#/visao-geral'), 'overview');
    assert.equal(aliasRedirectForRoute('#/'), null);
    assert.equal(journey.defaultRoute, '#/visao-geral');
  });

  it('mantém arquivos dentro do limite', () => {
    const lines = source('../src/components/overview-view.tsx').trimEnd().split('\n').length;
    assert.ok(lines <= 350);
  });
});