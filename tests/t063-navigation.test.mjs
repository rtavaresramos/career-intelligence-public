import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  aliasRedirectForRoute,
  navHrefForRoute,
  profileSectionForRoute,
  tabForRoute,
} from '../src/domain/career-routes.ts';

function source(relativePath) {
  return readFileSync(new URL(relativePath, import.meta.url), 'utf8');
}

describe('T-063 canonical routes and aliases', () => {
  it('maps the navigation tabs and keeps explicit #/ on Candidaturas', () => {
    assert.equal(tabForRoute('#/visao-geral'), 'overview');
    assert.equal(tabForRoute('#/'), 'applications');
    assert.equal(tabForRoute('#/roadmap'), 'roadmap');
    assert.equal(tabForRoute('#/index.html'), 'applications');
    assert.equal(tabForRoute('#/demo.html'), 'applications');
    assert.equal(tabForRoute('#/vagas/demo-job-01'), 'applications');
    assert.equal(tabForRoute('#/perfil?secao=fontes'), 'profile');
    assert.equal(tabForRoute('#/sources'), 'sources');
    assert.equal(navHrefForRoute('#/sources'), '#/sources');
    assert.equal(tabForRoute('#/grader'), null);
    assert.equal(navHrefForRoute('#/vagas/demo-job-01'), '#/');
    assert.equal(navHrefForRoute('#/grader'), null);
    assert.equal(aliasRedirectForRoute('#/'), null);
  });

  it('recognizes only the two valid profile sections', () => {
    assert.equal(profileSectionForRoute('#/perfil'), null);
    assert.equal(profileSectionForRoute('#/perfil?secao=documentos'), 'documentos');
    assert.equal(profileSectionForRoute('#/perfil?secao=fontes'), 'fontes');
    assert.equal(profileSectionForRoute('#/perfil?secao=xyz'), null);
  });

  it('rewrites legacy document links and redirects old source links', () => {
    assert.deepEqual(aliasRedirectForRoute('#/documentos'), {
      to: '#/perfil?secao=documentos',
      notice: 'Legacy route redirected to Profile · Documents.',
    });
    assert.deepEqual(aliasRedirectForRoute('#/fontes'), {
      to: '#/sources',
      notice: 'Job sources moved to Sources.',
    });
    assert.deepEqual(aliasRedirectForRoute('#/perfil?secao=fontes'), {
      to: '#/sources',
      notice: 'Job sources moved to Sources.',
    });
  });
});

describe('T-063 navigation and shell guards', () => {
  it('keeps the canonical links in the decided order without tab semantics', () => {
    const src = source('../src/components/career-navigation.tsx');
    const order = ['Overview', 'Applications', 'Sources', 'Roadmap', 'Profile'].map((label) => src.indexOf(`label: '${label}'`));

    assert.ok(order.every((index) => index >= 0));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    assert.equal((src.match(/label: '/g) ?? []).length, 5);
    assert.ok(src.includes('aria-label="Main navigation"'));
    assert.ok(src.includes('href: OVERVIEW_ROUTE'));
    assert.ok(src.includes('href: BOARD_ROUTE'));
    assert.ok(src.includes('href: ROADMAP_ROUTE'));
    assert.ok(src.includes('href: PROFILE_ROUTE'));
    assert.ok(src.includes('href={href}'));
    assert.ok(src.includes("aria-current={state === 'active' ? 'page' : undefined}"));
    assert.ok(src.includes('data-state={state}'));
    assert.ok(src.includes('aria-disabled="true"'));
    assert.ok(src.includes('tabIndex={0}'));
    assert.ok(src.includes('onLockedActivation?.(reason)'));
    assert.ok(src.includes('data-[state=active]:underline'));
    assert.ok(!src.includes('role="tablist"'));
    assert.ok(!src.includes('aria-selected'));
  });

  it('renders the overview metrics view', () => {
    const src = source('../src/components/overview-view.tsx');

    assert.ok(src.includes('<h1 id="overview-title" className='));
    assert.ok(src.includes('>Overview</h1>'));
    assert.ok(src.includes('aria-labelledby="overview-title"'));
    assert.ok(src.includes('Applications in progress'));
    assert.ok(!src.includes('Em preparação'));
  });

  it('canonicalizes redirects before focus and announces the status', () => {
    const app = source('../src/app.tsx');
    const routes = source('../src/domain/career-routes.ts');

    assert.ok(app.includes('aliasRedirectForRoute(route)'));
    assert.ok(app.includes('replaceRoute(alias.to)'));
    assert.ok(app.includes('useRouteFocus(route)'));
    assert.ok(app.includes('onLockedActivation={setLockedNotice}'));
    assert.ok(app.includes('onboarding.lockedRouteReason ?? lockedNotice'));
    assert.ok(app.includes('role="status"'));
    assert.ok(routes.includes('window.history.replaceState'));
    assert.ok(routes.includes('?secao=${section}'));
  });
});

describe('T-063 displaced surfaces', () => {
  it('moves Documentos into a Perfil accordion and keeps Fontes paused', () => {
    const profile = source('../src/components/profile-library.tsx');
    const accordions = source('../src/components/profile-library-accordions.tsx');
    const documents = source('../src/components/profile-documents-accordion.tsx');
    const sources = source('../src/components/profile-sources-accordion.tsx');
    const panel = source('../src/components/sources-panel.tsx');

    assert.ok(profile.includes('<ProfileLibraryAccordions'));
    assert.ok(!profile.includes('<ProfileSourcesCard'));
    assert.ok(accordions.includes('type="multiple"'));
    assert.ok(accordions.includes('variant="card"'));
    assert.ok(accordions.includes('<ProfileDocumentsAccordion'));
    assert.ok(!accordions.includes('<ProfileSourcesAccordion'), 'discovery stays paused (T-088)');
    assert.ok(documents.includes('<AccordionItem value="documentos">'));
    assert.ok(documents.includes('<DocumentsListSection'));
    assert.ok(sources.includes('<AccordionItem value="fontes">'));
    assert.ok(sources.includes('<SourcesPanel'));
    assert.ok(!panel.includes('<main'));
  });

  it('offers analysis on accepted cards and preserves the standalone flow', () => {
    const card = source('../src/components/triage-kanban-card.tsx');
    const documents = source('../src/components/profile-documents-accordion.tsx');
    const app = source('../src/components/app-view-switch.tsx');
    const detail = source('../src/components/job-detail.tsx');

    assert.ok(card.includes('isPreparationStatus(job.status)'));
    assert.ok(card.includes('Analyze resume for ${job.role} at ${job.company}'));
    assert.ok(card.indexOf('Analyze resume') > card.indexOf('<KanbanCard'));
    assert.ok(documents.includes('onClick={onCompareDocuments}'), 'standalone analysis runs through the callback');
    assert.ok(!documents.includes('href="#/grader"'), 'the standalone action must not carry a stale job link');
    assert.ok(app.includes('route === GRADER_ROUTE'));
    assert.ok(app.includes('<StandaloneGraderView'));
    assert.ok(app.includes('isProfileRoute(route)'));
    assert.ok(app.includes('journey.unlocks.grader'));
    assert.ok(detail.includes('id="analysis-panel"'));
  });

  it('keeps every touched implementation file within 350 lines', () => {
    const files = [
      '../src/app.tsx',
      '../src/components/app-view-switch.tsx',
      '../src/components/career-navigation.tsx',
      '../src/components/job-board.tsx',
      '../src/components/overview-view.tsx',
      '../src/components/profile-documents-accordion.tsx',
      '../src/components/profile-evidence-section.tsx',
      '../src/components/profile-library-accordions.tsx',
      '../src/components/profile-library-modals.tsx',
      '../src/components/profile-library.tsx',
      '../src/components/profile-sources-accordion.tsx',
      '../src/components/profile-summary-card.tsx',
      '../src/components/sources-panel.tsx',
      '../src/components/triage-kanban-card.tsx',
      '../src/domain/career-routes.ts',
      '../src/hooks/use-route-focus.ts',
    ];

    for (const file of files) {
      const lines = source(file).trimEnd().split('\n').length;
      assert.ok(lines <= 350, `${file} tem ${lines} linhas`);
    }
  });
});
