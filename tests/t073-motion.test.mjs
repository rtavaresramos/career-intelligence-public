import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

register(new URL('./tsx-loader.mjs', import.meta.url));

const { boardEntranceFor, CI_ENTER, CI_ENTER_3, CiStatus, ViewEnter, viewEntranceFor } = await import('../src/motion.ts');
const { AppViewSwitch } = await import('../src/components/app-view-switch.tsx');
const { CareerNavigation } = await import('../src/components/career-navigation.tsx');
const { JobBoard } = await import('../src/components/job-board.tsx');
const { emptyProfileState } = await import('../src/domain/profile.ts');
const { evaluateOnboardingJourney } = await import('../src/domain/onboarding-journey.ts');

const FILES = {
  css: '../src/styles.css',
  motion: '../src/motion.ts',
  app: '../src/app.tsx',
  view: '../src/components/app-view-switch.tsx',
  nav: '../src/components/career-navigation.tsx',
  board: '../src/components/job-board.tsx',
  profile: '../src/components/profile-library.tsx',
  sources: '../src/components/sources-panel.tsx',
  detail: '../src/components/job-detail.tsx',
  test: '../tests/t073-motion.test.mjs',
  pkg: '../package.json',
};

function source(key) {
  return readFileSync(new URL(FILES[key], import.meta.url), 'utf8');
}

function render(Component, props = {}) {
  return renderToStaticMarkup(React.createElement(Component, props));
}

function buttonBlocks(code) {
  return [...code.matchAll(/<Button\b[\s\S]*?<\/Button>/g)].map(([block]) => block);
}

function labeledButtons(code, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`>\\s*${escaped}\\s*</Button>`);
  return buttonBlocks(code).filter((block) => pattern.test(block));
}

const noop = () => {};
const journey = evaluateOnboardingJourney({
  profileState: emptyProfileState(),
  enabledSourcesCount: 1,
  applicationsCount: 0,
  mode: 'personal',
});

function viewProps(overrides = {}) {
  return {
    route: '#/visao-geral',
    entryRoute: null,
    firstLoad: true,
    activeRouteId: null,
    activeJob: null,
    applications: [],
    preferenceSignals: [],
    declaredProfile: null,
    loading: true,
    query: '',
    setQuery: noop,
    viewMode: 'kanban',
    setViewMode: noop,
    openCreateModal: noop,
    openEditModal: noop,
    openCapture: noop,
    navigateToDetail: noop,
    navigateToBoard: noop,
    moveStatus: async () => {},
    handlePreparation: async () => {},
    onRequestDelete: noop,
    onTriageAccept: async () => {},
    onTriageReject: async () => {},
    onUndoPreferenceSignal: async () => {},
    onResetPreferences: async () => {},
    repository: { mode: 'personal' },
    journey,
    enabledSourcesCount: 1,
    totalSourcesCount: 11,
    lockedReason: null,
    onStateChange: noop,
    onActivateDefaultSources: async () => {},
    onPreferencesChange: noop,
    canAnalyze: false,
    onAnalyze: noop,
    analysisJobId: '',
    onSelectAnalysisJobId: noop,
    ...overrides,
  };
}

function boardProps(overrides = {}) {
  return {
    applications: [],
    preferenceSignals: [],
    loading: true,
    query: '',
    setQuery: noop,
    viewMode: 'kanban',
    setViewMode: noop,
    openCreateModal: noop,
    openEditModal: noop,
    navigateToDetail: noop,
    moveStatus: async () => {},
    onTriageAccept: async () => {},
    onTriageReject: async () => {},
    onUndoPreferenceSignal: async () => {},
    onResetPreferences: async () => {},
    onCapture: noop,
    canAnalyze: false,
    onAnalyze: noop,
    ...overrides,
  };
}

describe('T-073 primitivas CSS-only', () => {
  it('declara keyframes, atrasos e transicao explicita no styles.css', () => {
    const css = source('css');

    assert.match(css, /@keyframes ci-enter/);
    assert.match(css, /opacity: 0;/);
    assert.match(css, /opacity: 1;/);
    assert.match(css, /translateY\(8px\)/);
    assert.match(css, /translateY\(0\)/);
    assert.match(css, /blur\(4px\)/);
    assert.match(css, /blur\(0\)/);
    assert.match(css, /animation: ci-enter 300ms ease-out both;/);
    assert.match(css, /\.ci-enter-1 \{ animation-delay: 0ms; \}/);
    assert.match(css, /\.ci-enter-2 \{ animation-delay: 100ms; \}/);
    assert.match(css, /\.ci-enter-3 \{ animation-delay: 200ms; \}/);
    assert.match(css, /\.ci-shell > header/);
    assert.match(css, /\.ci-crossfade \{/);
    assert.match(css, /transition-property: opacity, filter, scale;/);
    assert.match(css, /transition-duration: 300ms;/);
    assert.match(css, /cubic-bezier\(0\.2, 0, 0, 1\)/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
    assert.doesNotMatch(css, /transition:\s*all|transition-all|will-change/);
  });

  it('exporta as classes reutilizaveis com reduced motion em todas', () => {
    const motion = source('motion');

    for (const name of ['CI_ENTER', 'CI_ENTER_1', 'CI_ENTER_2', 'CI_ENTER_3', 'CI_TAP', 'CI_CROSSFADE', 'CI_STATUS', 'CI_STATUS_SPINNER']) {
      assert.match(motion, new RegExp(`export const ${name} =`));
    }
    for (const token of ['ci-enter', 'ci-enter-1', 'ci-enter-2', 'ci-enter-3', 'ci-crossfade', 'ci-status']) {
      assert.ok(motion.includes(`'${token}`) || motion.includes(`${token} `), `classe ausente: ${token}`);
    }
    assert.match(motion, /active:scale-\[0\.96\] transition-transform duration-150 ease-out/);
    assert.match(motion, /transition-\[opacity,filter,scale\] duration-300/);
    assert.match(motion, /group-data-\[state=active\]:scale-100/);
    assert.match(motion, /group-data-\[state=inactive\]:blur-\[4px\]/);
    assert.match(motion, /LoaderCircle/);
    assert.match(motion, /animate-spin motion-reduce:animate-none/);
    assert.match(motion, /role: 'status', 'aria-busy': true/);
    assert.match(motion, /const REDUCED = 'motion-reduce:animate-none motion-reduce:transition-none'/);
    assert.equal((motion.match(/\$\{REDUCED\}/g) ?? []).length, 7);
    assert.doesNotMatch(motion, /transition-all|transition:\s*all|will-change/);
  });

  it('nao adiciona dependencia de animacao nem transition-all no app', () => {
    const pkg = JSON.parse(source('pkg'));
    const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });

    for (const banned of ['motion', 'framer-motion', 'motion-dom', 'motion-utils']) {
      assert.equal(names.includes(banned), false, `dependencia indevida: ${banned}`);
    }
    for (const key of ['app', 'view', 'nav', 'board', 'profile', 'sources', 'detail']) {
      const code = source(key);
      assert.doesNotMatch(code, /transition-all|transition:\s*all/, key);
    }
  });

  it('mantem todos os arquivos tocados dentro de 350 linhas', () => {
    for (const key of Object.keys(FILES)) {
      const lines = source(key).trimEnd().split('\n').length;
      assert.ok(lines <= 350, `${key} tem ${lines} linhas`);
    }
  });
});

describe('T-073 load, troca de rota e sinal estatico', () => {
  it('aplica a sequencia de entrada a casca e ao conteudo por rota', () => {
    const app = source('app');
    const view = source('view');
    const nav = source('nav');

    assert.match(app, /className="ci-shell[^"]*"/);
    assert.doesNotMatch(app.match(/className="ci-shell[^"]*"/)?.[0] ?? '', /ci-enter/);
    assert.match(app, /firstRoute = React\.useRef\(routeState\)/);
    assert.match(app, /entryRoute=\{entryRoute\}/);
    assert.match(app, /firstLoad=\{firstLoad\.current\}/);
    assert.match(view, /ViewEnter key=\{entrance\.key\} className=\{entrance\.className\}/);
    assert.match(view, /viewEntranceFor\(\{ route, firstLoad, entryRoute, defaultRoute: journey\.defaultRoute \}\)/);
    assert.match(nav, /CI_ENTER_2/);
    assert.match(nav, /CI_TAP/);
    assert.match(nav, /aria-current=\{state === 'active' \? 'page' : undefined\}/);
    assert.match(nav, /data-state=\{state\}/);
    assert.match(nav, /data-\[state=active\]:underline/);
  });

  it('renderiza o wrapper keyed com ci-enter-3 e um unico main', () => {
    const html = render(AppViewSwitch, viewProps());
    const wrapper = html.match(/<div class="([^"]*ci-enter-3[^"]*)">/)?.[1] ?? '';

    assert.match(wrapper, /min-w-0/);
    assert.match(wrapper, /motion-reduce:animate-none/);
    assert.match(wrapper, /motion-reduce:transition-none/);
    assert.equal((html.match(/<main\b/g) ?? []).length, 1);
    assert.match(html, /<main id="main-content"[^>]*tabindex="-1"/);
    assert.doesNotMatch(html, /ci-enter-1|ci-enter-2/);
  });

  it('mantem data-state, aria-current e underline na navegacao', () => {
    const html = render(CareerNavigation, {
      route: '#/visao-geral',
      hasProfile: true,
      unlocks: { documents: true, grader: true, sources: true, applications: true },
    });

    assert.match(html, /class="[^"]*ci-enter-2[^"]*"/);
    assert.match(html, /data-state="active"/);
    assert.match(html, /aria-current="page"/);
    assert.match(html, /data-state="inactive"/);
    assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1);
    assert.match(html, /active:scale-\[0\.96\]/);
  });

  it('congela a classe de entrada da montagem atual', () => {
    const frozen = render(ViewEnter, { children: React.createElement('span', null, 'x'), className: 'ci-enter-3' });
    assert.match(frozen, /class="[^"]*ci-enter-3[^"]*"/);
  });

  it('mantem CI_ENTER_3 no redirect de entry e so troca a chave na navegacao', () => {
    const entry = viewEntranceFor({ route: '/', firstLoad: true, entryRoute: '/', defaultRoute: journey.defaultRoute });
    const redirected = viewEntranceFor({ route: journey.defaultRoute, firstLoad: false, entryRoute: '/', defaultRoute: journey.defaultRoute });
    const direct = viewEntranceFor({ route: '#/visao-geral', firstLoad: true, entryRoute: null, defaultRoute: journey.defaultRoute });
    const later = viewEntranceFor({ route: '#/', firstLoad: false, entryRoute: '/', defaultRoute: journey.defaultRoute });

    assert.equal(entry.key, 'entry');
    assert.equal(redirected.key, 'entry');
    assert.equal(entry.className, CI_ENTER_3);
    assert.equal(redirected.className, CI_ENTER);
    assert.deepEqual(direct, { key: '#/visao-geral', className: CI_ENTER_3 });
    assert.deepEqual(later, { key: '#/', className: CI_ENTER });

    const html = render(AppViewSwitch, viewProps({ route: journey.defaultRoute, entryRoute: '/', loading: false }));
    assert.match(html, /<div class="min-w-0 ci-enter-3 /);
  });
});

describe('T-073 mudancas de estado com sinal estatico', () => {
  it('usa linha de status acessivel em todos os carregamentos da rodada', () => {
    const html = render(CiStatus, { label: 'Loading jobs…' });

    assert.match(html, /role="status"/);
    assert.match(html, /aria-busy="true"/);
    assert.match(html, /animate-spin motion-reduce:animate-none/);
    assert.match(html, /Loading jobs…/);
    assert.match(html, /ci-status/);

    const labels = {
      view: 'Loading job…',
      board: 'Loading jobs…',
      profile: 'Loading profile…',
      sources: 'Loading sources…',
    };
    for (const [key, label] of Object.entries(labels)) {
      assert.ok(source(key).includes(`CiStatus label="${label}"`), `${key} sem status de carregamento`);
    }
  });

  it('anima so o conteudo das abas Quadro/Tabela e troca os icones por crossfade', () => {
    const board = source('board');

    assert.match(board, /<ViewEnter key=\{viewMode\} className=\{boardEntranceFor\(loading, animateViewMode\)\}>/);
    assert.match(board, /React\.useEffect\(\(\) => \{ if \(loading\) setAnimateViewMode\(false\); \}, \[loading\]\)/);
    assert.match(board, /if \(value !== viewMode\) setAnimateViewMode\(true\);/);
    assert.match(board, /triggerClassName=\{CI_TAP\}/);
    assert.equal((board.match(/<CrossfadeIcon/g) ?? []).length, 2);
    assert.match(source('motion'), /group-data-\[state=active\]:scale-100/);
    assert.match(source('motion'), /absolute inset-0 grid place-items-center/);
  });

  it('nao reanima o conteudo quando loading resolve e anima apenas a troca do usuario', () => {
    const loadingHtml = render(JobBoard, boardProps());
    const readyHtml = render(JobBoard, boardProps({ loading: false }));

    assert.match(loadingHtml, /Loading jobs…/);
    assert.doesNotMatch(loadingHtml, /<div class="min-w-0">/);
    assert.match(readyHtml, /<div class="min-w-0">/);
    assert.doesNotMatch(readyHtml, /min-w-0 ci-enter/);
    assert.equal(boardEntranceFor(true, true), '');
    assert.equal(boardEntranceFor(false, false), '');
    assert.equal(boardEntranceFor(false, true), CI_ENTER);
  });

  it('aplica tap nos botoes proprietarios e preserva estados do Switch', () => {
    const board = source('board');
    const sources = source('sources');
    const preferencesButton = buttonBlocks(board).find((block) => block.includes('ref={preferencesTriggerRef}'));
    const sourcesCapture = labeledButtons(sources, 'Add a job from a listing');
    const retries = labeledButtons(sources, 'Try again');

    assert.ok(preferencesButton && preferencesButton.includes('className={CI_TAP}'));
    assert.match(board, /\{ label: 'Add job', onClick: \(\) => openCreateModal\('Para avaliar'\)/);
    assert.equal(sourcesCapture.length, 1);
    assert.ok(sourcesCapture.every((block) => block.includes('className={CI_TAP}')));
    assert.equal(retries.length, 2);
    assert.ok(retries.every((block) => block.includes('className={CI_TAP}')));
    assert.match(board, /triggerClassName=\{CI_TAP\}/);
    assert.equal((source('detail').match(/CI_TAP/g) ?? []).length, 4);
    assert.match(source('profile'), /className=\{CI_TAP\}/);
    assert.match(sources, /data-\[state=unchecked\]/);
    assert.match(sources, /aria-label=\{sourceSwitchLabel\(source\.name, enabled\)\}/);
  });
});
