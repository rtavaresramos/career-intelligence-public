# T-063 · Engineering feasibility and implementation plan

- Role: `engenheiro-frontend` · Pass: discovery only · `2026-11-29`
- Scope: read-only code inspection. No source, spec, board, activity, decision, `.local-data/`, `.env`, server or commit changes. This file is the only write.
- Decision status: Product/Design are still deciding. This plan branches on the outcome instead of choosing one.

## 1. Baseline verification (read-only)

| Check | Result |
|---|---|
| `node-clean/node --test tests/*.test.mjs` | 141 tests, 141 pass, 0 fail |
| `node-clean/node node_modules/typescript/bin/tsc --noEmit` | no diagnostics |
| `node-clean/node scripts/check-demo-bundle.mjs` | PASS, 7 files in `dist-demo/`, 0 violations |

Line-count guard is already false at baseline (per T-061 review): `src/components/profile-library.tsx` 433, `src/domain/profile.ts` 358, `src/components/job-board.tsx` 352, `server/db.mjs` 350, `src/app.tsx` 311. New work must not add lines to the over-limit files; extract instead.

## 2. Current-state map

| File / lines | Responsibility relevant to T-063 |
|---|---|
| `src/components/career-navigation.tsx` (67) | `navigation` array `:28-34` defines order, `visible`, `unlocked`, `lockReason`; `DEFAULT_UNLOCKS` `:13-18`; link vs locked `<span role="link" aria-disabled>` `:41-64`; `aria-current` and `data-state` compare `route === href` `:46-47`. It is a plain `<nav>` + anchor list, not Radix Tabs, so reordering is data-only. |
| `src/app.tsx` (311) | `parseRouteId` `:30-37`; `currentRoute` `:39-41` (hash or `#${pathname}`); `route` state `:53`; discovery gate `:72-77`; preference-signal effect `:111-114`; `hashchange` `:116-122`; `navigateToBoard` `:125-127` always writes `#/`; `actions` `:129-141`; `effectiveNavRoute` `:190-192`; `renderProfileView` `:194-208`; `BoardHeader defaultHref` `:215`; `CareerNavigation` `:222-228`; route chain `:242-290` (`fontes` → `grader` → `perfil`/`documentos` → detail → board fallback). |
| `src/domain/onboarding-journey.ts` (124) | Unlock/reason types `:22-34`; journey type `:43-50` with `defaultRoute: '#/perfil' \| '#/'`; `LOCK_REASONS` `:52-57`; unlock criteria `:98-103`; `steps` `:105-110` (profile, documents, analysis-sources, applications); `defaultRoute` `:112`; `getRouteLockReason` `:116-124` maps legacy routes to unlocks; `#/index.html` is treated as board. |
| `src/hooks/use-onboarding-state.ts` (123) | Builds journey `:73-81`; `isBoardRoute` `:83`; redirects `''`/`#/`/`#/index.html` to `#/perfil` when default is profile `:86-91`; exposes `lockedRouteReason` `:93-95`, `syncOnboarding`, `setSourcePreferences`, `activateDefaultSources`. |
| `src/use-discovered-applications.ts` (37) | 5 s refresh, enabled only when `App` passes the flag; `App` gates it on `route === '#/' \|\| '#/index.html'` (`app.tsx:76`). |
| `src/components/board-header.tsx` (87) | Wordmark anchor `href={defaultHref}` `:41-46`; Demo reset button `:65-83`. |
| `src/hooks/use-application-actions.ts` | `navigateToBoard()` after delete `:108` and after Demo reset `:132`; reset also clears profile and calls `syncOnboarding(null)` `:119-134`. |
| `src/components/job-detail.tsx` (237) | Receives `analysis?: React.ReactNode` `:50-58` and renders it at `:233`; breadcrumb hardcodes `#/` `:103-115`. `App` already passes `CurriculumAnalysis` into detail `:270-277` with `key={activeJob.id}`. |
| `src/components/curriculum-analysis.tsx` (321) | Props `{ job?, profile?, evaluations?, pdfExtractor? }` `:21-26`; owns step/selection/pdf/result/history state `:27-48`; already works embedded in detail and standalone. |
| `src/components/standalone-grader-view.tsx` (59) | Route-only wrapper: job selector + `CurriculumAnalysis` keyed by selected job `:28-56`; includes "Analisar sem salvar em uma vaga" `:41`. |
| `src/components/profile-library.tsx` (433) | `section: 'profile' \| 'documents'` `:38-47`; branch `:184-203`; `navigateTo` `:198-200`; profile view `:219-349`; `ProfileSourcesCard onOpenSources={() => navigateTo('#/fontes')}` `:335-342`; documents view `:350-357` renders `DocumentsListSection`; modals `:359-430`. Documents is a section of this component but is **not** visible inside the `profile` section today — it is a second view behind `#/documentos`. |
| `src/components/profile-sources-card.tsx` (80) | `onOpenSources` prop `:19`; "Gerenciar/Configurar fontes" button `:73-75`; shows lock reason/badge `:43-64`. Natural accordion trigger candidate. |
| `src/components/job-sources.tsx` (123) | Props `repository`, `onCapture`, `onPreferencesChange` `:6-10`; local preferences/pending/errors `:19-23`; load effect `:25-39`; save `:41-57`; renders `<main id="main-content">` `:60`. |
| `src/components/documents-list-section.tsx` (143) | Document cards, activate/preview/empty states; string-guarded by tests. |
| `src/components/profile-completion-card.tsx` | Next-CTA navigates to `#/documentos`, `#/fontes`, `#/` `:31,34,42`. |
| `tests/e2e/*.mjs` | `t018-preparation.mjs:193` deep-links `demo.html#/documentos`; `:138` and `slice-1-personal-history.mjs:58` use `#/vagas/<id>`; `slice-1-baseline.mjs:39` opens `demo.html` with no hash. |

## 3. Decision points that change code

| Product/Design choice | Code consequence |
|---|---|
| Final tab order and labels | Only the `navigation` array in `career-navigation.tsx` changes. No telemetry exists; the order is a declared hypothesis, not a measured fact. |
| Documentos loses its tab | Set `visible: false` or remove the item, and add a real entry from Perfil: render `DocumentsListSection` inside the `profile` branch of `profile-library.tsx` (state, `busy`, `openEditor('document')`, `save` are already in scope) or an explicit in-page section with a link to `#/documentos`. Keep the legacy route rendering. |
| Fontes loses its tab and becomes accordion in Perfil | Replace `ProfileSourcesCard onOpenSources` navigation with a local open state in `ProfileLibrary`, wrap the sources panel in UI Lab `Accordion`/`AccordionItem`/`AccordionTrigger`/`AccordionContent` (exported from `@personal-platform/ui`), and render `JobSources` inside. Keep `#/fontes` as an alias that opens the Perfil view with the accordion expanded. |
| Análise de currículo loses its tab | Keep `#/grader` resolving (deep-link requirement) and add an action in `JobDetail` (uses the existing `analysis` slot or a header button that scrolls/focuses it). Preserve the standalone "sem vaga" capability: either retain `StandaloneGraderView` behind the legacy route or register a new explicit entry (e.g. Documentos/Perfil). Removing both would delete functionality and violate criterion 2. |
| Visão geral is a tab (`#/visao-geral`) | New item in `career-navigation.tsx`, new branch in `app.tsx`, lock mapping in `getRouteLockReason`, default-route type change, redirect logic, discovery gate, `BoardHeader defaultHref`, plus overview component/domain module and tests. |
| Visão geral is a block on Candidaturas | No new route and no `defaultRoute` change; render at the top of the `JobBoard` branch. This conflicts with D-034 unless Product explicitly reconciles it; do not silently keep D-034. |
| D-034 applied without accepted T-061 spec | Engineering must not ship computed metrics or invented numbers. See Sequence A vs B below. |
| Overview inherits `unlocks.applications` vs new `unlocks.overview` | Reusing the existing unlock is cheaper (no new lock reason/step/test churn). A new field touches `OnboardingUnlocks`, `OnboardingLockReasons`, `LOCK_REASONS`, `steps`, `getRouteLockReason`, `career-navigation.tsx` and `tests/onboarding-journey.test.mjs`. Requires explicit Product decision. |
| Redirect clean `#/` to default vs keep board | Changing this touches `use-onboarding-state.ts:83-95`, `app.tsx:190-192` and onboarding tests. Keep current behavior unless D-034 is authorized together with a redirect rule. |

## 4. Embedding without duplicating state

- **`JobSources`**: keep it as the single owner of `preferences`, `pending` and `errors`, and keep `onPreferencesChange` wired to `onboarding.setSourcePreferences` (the same path used at `app.tsx:245`). The parent should own only accordion open/closed UI state.
- **Nested `<main>`**: `JobSources` renders `<main id="main-content">`. Embedding it inside `ProfileLibrary`'s `<main id="main-content">` creates duplicate IDs and two skip-link targets. Extract a `SourcesPanel` presentational component (no `<main>`, no focus target) used by both the standalone route wrapper and the accordion; the route wrapper keeps the `<main>` shell. Do not copy the load/save logic.
- **Accordion remount**: Radix `AccordionContent` unmounts collapsed content, so in-flight `pending`/error state is lost on collapse. Acceptable if repository is the source of truth; if not, use controlled `value` plus `forceMount`/hidden content. Decide with Design; do not lift preferences state into `ProfileLibrary`.
- **Documents**: `DocumentsListSection` is already the right unit; do not use native `<details>/<summary>` — `tests/documents-list-section.test.mjs:17` asserts their absence. If a fold is needed, use UI Lab `Accordion` in the parent and leave the guarded strings untouched.
- **Analysis**: `CurriculumAnalysis` already accepts optional `job`; its state is keyed by `activeJob.id` in `app.tsx:274`. Any new action must reuse that key strategy, not mount a second uncontrolled instance with the same job id.

## 5. Sequence A — Visão geral still has no accepted spec

Goal: apply the navigation architecture that does not depend on the overview, without anticipating T-061.

1. Implement only the decided order/visibility changes in `career-navigation.tsx`. If Product keeps a "Visão geral" slot, render no numbers: an explicit `Em preparação` placeholder with no KPI values, and document it as temporary (criterion 4). Do **not** add `#/visao-geral` to `defaultRoute`, `getRouteLockReason` or the Demo bundle in this sequence.
2. Keep `defaultRoute: '#/perfil' | '#/'`, `getRouteLockReason`, `use-onboarding-state.ts:83-95` and discovery gate unchanged; current deep links and onboarding redirect keep working.
3. Add parent entries for removed tabs (§4): `ProfileLibrary` + `SourcesPanel`/accordion, `JobDetail` action for analysis. Keep `#/documentos`, `#/grader`, `#/fontes`, `#/`, `#/index.html` resolvable; map `effectiveNavRoute` to the parent tab so `aria-current` stays correct on embedded routes.
4. If `app.tsx` exceeds 350 lines, extract route mapping/rendering into a new `src/components/app-view-switch.tsx` or `src/hooks/use-career-route.ts` before adding code, not after.
5. Update tests only where behavior changed: add a navigation-order/aria-current test (new file preferred), adjust e2e deep-link expectations, keep `documents-list-section.test.mjs` string guards intact. `onboarding-journey.test.mjs` should remain green without edits in this sequence.

Estimated touched files: **6-9 modified + 1-2 new**. Core: `career-navigation.tsx`, `app.tsx`, `profile-library.tsx`, `job-sources.tsx`, `profile-sources-card.tsx`, `job-detail.tsx`, optionally `use-onboarding-state.ts` for parent-route mapping. Tests: 1-2 files.

## 6. Sequence B — accepted overview spec arrives

Precondition: corrected T-061 brief accepted by PO; D-032/D-033/D-034 reconciled with the spec, including the definition of "Vagas em andamento", window rules, `—` vs `0`, event payload/retention, and E8/V4 data access.

1. Add `src/components/overview-view.tsx` (UI Lab only: `MetricCard`, `StatBar`, `FilterPills`, `ActivityLog`, `EmptyState`, `Skeleton`, `Banner`) and `src/domain/overview-metrics.ts` (pure calculations, `status` vs `occurredAt`). Keep both well under 350 lines.
2. Add `tests/overview-metrics.test.mjs` and extend navigation tests for the new tab, `aria-current`, locked state and mobile labels.
3. Widen `OnboardingJourney.defaultRoute` to `'#/perfil' | '#/' | '#/visao-geral'`; decide whether `steps` gains an overview step and whether `getRouteLockReason('#/visao-geral')` inherits `unlocks.applications` or a new unlock. Update `tests/onboarding-journey.test.mjs` assertions at `:32,77,125,134,146,168`.
4. Update `use-onboarding-state.ts`: redirect clean Personal to `#/visao-geral` only after onboarding; keep `#/perfil` while locked. Preserve alias handling for `''`, `#/`, `#/index.html`, `#/demo.html`-without-hash and explicit legacy links (redirect with a clear `Banner` or keep rendering).
5. Update `app.tsx`: add the overview branch, normalize `effectiveNavRoute` for unknown hashes, map detail routes to Candidaturas, and extend the discovery gate (`app.tsx:76`) and preference-signal effect (`:111-114`) to the overview route so background refresh does not stop on the new landing page. Extract view switching if the file crosses 350 lines.
6. Update `BoardHeader defaultHref` (logo target) and the "Ver candidaturas" CTA (`#/` stays board, not overview).
7. If E8/V4 require BFF endpoints, add them behind the server allowlist first. The Demo build must remain free of `/evaluations`, `/api/*`, `node:sqlite` and other `check-demo-bundle.mjs:8-26` patterns; rebuild `dist-demo/` before running the guard. Do not leave `#/visao-geral` strings in a Demo bundle produced without an accepted spec.
8. Sequence A embedding work (§5) still applies; sequence B adds the overview on top, not instead.

Estimated touched files: **12-16 modified + 2-4 new**. Adds `onboarding-journey.ts`, `use-onboarding-state.ts`, `board-header.tsx`, `use-discovered-applications.ts` (or its gate in `app.tsx`), overview component/domain/test, navigation/onboarding tests, and possibly `server/bff.mjs` + `scripts/check-demo-bundle.mjs` if new endpoints are introduced.

## 7. Concrete risks and mitigations

| Risk | Mitigation |
|---|---|
| `app.tsx` at 311 lines; overview branch + route normalization + parent mapping can cross 350. | Extract `app-view-switch.tsx` / `use-career-route.ts` first; keep route constants and parent mapping in one place. |
| Baseline already over 350 (`profile-library.tsx` 433, `profile.ts` 358, `job-board.tsx` 352, `db.mjs` 350). | Do not append to those files; extract `SourcesPanel`/documents section from `ProfileLibrary`, or keep net line change ≤ 0. |
| Deep links `#/documentos`, `#/grader`, `#/fontes`, `#/`, `#/index.html`, plus no-hash `#/demo.html`. | Keep all aliases rendering or redirecting with a warning `Banner`; test each in Demo and Personal. `currentRoute()` at `app.tsx:39-41` does not recognize no-hash Demo as board — normalize it. |
| `effectiveNavRoute` currently maps detail to `#/` and locked routes to `#/perfil`; removing tabs can leave no active tab. | Introduce a single `routeToTab(route)` mapping (embedded route → parent tab) used by `CareerNavigation`; do not scatter ternaries. |
| Demo reset calls `navigateToBoard()` and `syncOnboarding(null)`; a new default changes the post-reset landing. | Verify seed numbers after reset; overview must read only seed/in-memory data, never SQLite or `.env`. |
| Discovery refresh and preference-signal reload stop if default becomes overview. | Extend both gates before switching default; otherwise new applications never appear on the landing page. |
| Nested `<main id="main-content">` if `JobSources` is embedded. | Extract `SourcesPanel` without `<main>`; route wrapper keeps the shell. |
| Accordion guards: `documents-list-section.test.mjs:17` forbids `<details`/`<summary`; exact string assertions at `:11-46`. | Use UI Lab `Accordion`; leave `documents-list-section.tsx` strings unchanged. |
| Demo bundle guard scans built `dist-demo/`, not source; stale artifacts can hide violations. | Rebuild Demo after changes, then run `check:demo-bundle`; keep backend-only strings out of client code. |
| No telemetry, so tab order rationale cannot be evidence-based. | Engineering only encodes the decided order; Product records frequency hypothesis and alternatives. |
| Mobile 390 × 844: segmented control wraps (`inline-flex flex-wrap`), accordion adds depth. | Verify no horizontal overflow, focus order matches visual order, and collapsed content does not trap focus. |

## 8. Verification checklist for the future implementation pass

- `tsc --noEmit`; `node --test tests/*.test.mjs`; `check:demo-bundle`; both Vite builds.
- Manual/Automated routes: `#/`, `#/perfil`, `#/documentos`, `#/grader`, `#/fontes`, `#/vagas/<id>`, `#/index.html`, no hash, and (Sequence B) `#/visao-geral`.
- State matrix: locked onboarding, partial profile, Demo seed, post-reset Demo, empty Personal, unknown/deleted job id.
- Accessibility: `aria-current`, `role="link" aria-disabled`, focus after navigation/modal/accordion, 390 × 844 without overflow.
- Confirm no code, spec, board or data files were modified by this discovery pass.

## 9. Limitation

This is a feasibility plan only. No implementation, rebuild, server start, commit or write outside `.scratch/T-063-engineering-plan.md` was performed. Product/Design decisions on order, removed tabs, overview placement and default route are still required before editing code.
