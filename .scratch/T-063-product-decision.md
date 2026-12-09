# T-063 · Product decision: tab order and secondary surfaces

- Role: `gerente-produto` (Rodrigo Labs) · Date: 2026-11-29 · Status: decision for trio/PO review.
- Scope: read-only analysis. No code, ficha, board, decisions, `.local-data`, `.env`, server or commit was changed.
- Inputs: T-063 spec; D-032/D-033/D-034 in `T-061.md`; the returned T-061 brief (`.scratch/T-061-overview-brief.md`); navigation, routing, onboarding and the cited components.
- UI strings below are kept exactly as in the approved T-022/D-014 language map.

## 1. Final decision

1. **Target tab order (left → right): Visão geral → Candidaturas → Perfil.** I accept Rodrigo's proposed order, but as an explicitly labelled hypothesis (§2), not as a measured result.
2. **Only three tabs remain.** Documentos, Fontes and Análise de currículo leave the bar; each keeps a documented, testable entry point (§3). No current capability is removed.
3. **Visão geral is phased.** In T-063 it is a shell with no numbers; real metrics wait for an accepted T-061 spec (§4).
4. **Canonical route table + redirects** in §5. Unlock keys and reasons stay unchanged; only their UI gates move (§5).
5. **D-034 is honoured without forcing redirects:** `journey.defaultRoute` becomes `#/visao-geral` after onboarding, while an explicit `#/` still opens Candidaturas and clean Personal still starts at `#/perfil`.

## 2. Frequency hypothesis (no telemetry)

There is no analytics client: `package.json` declares none, `server/logger.mjs` only covers `/api/*`, and the front end only swaps hash routes (`src/app.tsx:39-41,116-122`). D-033 fixes a **target** frequency (daily/weekly, two local events), not observed behaviour. All rows are **hypotheses H1-H6**, confidence low until the two local events from D-033 are instrumented and accepted.

| ID | Surface | Hypothesized interaction frequency | Basis |
|---|---|---|---|
| H1 | Visão geral | daily/weekly, before deciding the next step | D-033 target; Direction intent in T-021 and approved prototype. Still a hypothesis. |
| H2 | Candidaturas | daily during active search; weekly in maintenance | Board is the work area (`app.tsx:279-289`); it holds the actual queue. |
| H3 | Perfil | weekly/monthly, with peaks at onboarding and before campaigns | Editing is not routine; consumption happens via other surfaces. |
| H4 | Documentos | monthly / a few times per search cycle | Version activation is a setup task; already a section of `ProfileLibrary`. |
| H5 | Fontes | monthly / setup once, occasional tuning | Gate for Candidaturas (`onboarding-journey.ts:96-103`); not a daily destination. |
| H6 | Análise de currículo | occasional, per job or in a short batch | Value appears only when a description and documents exist. |

Ordering rule: **consume-first, configure-second**. H1/H2/H3 are recurring consumption/edit loops; H4/H5/H6 are support tasks attached to a specific decision. If H1 is later measured as < weekly, revisit the tab itself — D-033 already anticipates that branch.

## 3. Destination per surface

| Surface | Destination | Entry point | Gate / visibility | Legacy route |
|---|---|---|---|---|
| Visão geral | Route `#/visao-geral`, first tab; shell now, real view after T-061 | Tab + post-onboarding default | Inherits `unlocks.applications`; standard locked `span role="link" aria-disabled` with `LOCK_REASONS.applications` while locked | New canonical route |
| Candidaturas | Route `#/`, second tab (unchanged view) | Tab + wordmark + job breadcrumb | `unlocks.applications`; no change | `#/`, `''`, `#/index.html`, `#/demo.html` entry forms |
| Perfil | Route `#/perfil`, third tab | Tab; clean-Personal default | Available when `profileRepository` exists; its sections carry their own gates | `#/perfil` |
| Documentos | **Section inside Perfil**, no tab | `ProfileCompletionCard` CTA “Salvar currículo” → `#/perfil?section=documentos`; dedicated “Documentos” card with `DocumentsListSection` | `unlocks.documents`; blocked card shows `LOCK_REASONS.documents` | `#/documentos` → redirect + notice |
| Fontes | **Always-visible summary section + expandable controls inside Perfil**, no tab | `ProfileSourcesCard` “Gerenciar fontes” / “Configurar fontes” expands `JobSources` inline; “Adicionar vaga de um anúncio” stays available | `unlocks.sources` on the controls; summary/badge and lock reason remain visible | `#/fontes` → redirect + notice |
| Análise de currículo | **Action in Candidaturas + existing panel in job detail**, no tab | Secondary button “Analisar currículo” next to “Adicionar vaga” when `evaluationRepository` exists and unlocked; same action in the board empty state; per-job block already rendered in `JobDetail` (`app.tsx:270-277`) | `unlocks.grader`; hidden entirely when `evaluationRepository` is absent | `#/grader` → `#/?analysis=open` + notice |

Why a **section** instead of a pure accordion for Documentos/Fontes: both are onboarding gates, so hiding the summary would hide the unlock reason and the progress signal. The summary stays visible; only the controls expand. This still satisfies Rodrigo's "accordion no Perfil" intent without losing discoverability. Why a **global analysis action in addition to the per-job one**: `StandaloneGraderView` uniquely offers “Analisar sem salvar em uma vaga” and an optional job picker (`standalone-grader-view.tsx:29-56`); moving analysis only into a specific job would drop that capability.

## 4. `#/visao-geral` without invented numbers

Phase 0 (T-063): render a shell only — heading “Visão geral”, a visible `Badge` “Em preparação”, and an `EmptyState` such as “Indicadores em preparação. Acompanhe suas candidaturas enquanto isso.”. Primary CTA is conditional: unlocked → “Ver candidaturas” (`#/`); locked → “Completar perfil” (`#/perfil`). No KPI cards, no `—` placeholders, no progress percent, no E1-E8/V1-V4 values, no `Vagas em andamento` total, no `overview_view`/`overview_next_action` events. The shell is not an implementation of T-061 and does not read profile/job data.

- **D-032** (preparação final + enviadas) stays pending for the T-061 recomputation of E1; the stale Demo value 5 is not carried over.
- **D-033** (daily/weekly, two local events) fixes the target and authorizes scope, but instrumentation is deferred to the accepted spec.
- **D-034** (`#/visao-geral` as default after onboarding) is applied: `OnboardingJourney.defaultRoute` gains `#/visao-geral`; clean Personal keeps `#/perfil`; Demo, whose `applicationsReady` is true, starts on the shell.
- Exit criterion: when T-061 is accepted, replace the shell with the real view in the same tab position. No second navigation change. If PO rejects the shell-after-onboarding experience, escalate to Direction — do not silently revert D-034.

## 5. Route and unlock migration

Canonical routes (parsed from `window.location.hash`; the `?section=`/`?analysis=` suffix is view state inside the canonical page, not a new tab):

| Canonical URL | Resolves to | Notes |
|---|---|---|
| `#/visao-geral` | Visão geral | First tab; default after onboarding; inherits `unlocks.applications`. |
| `#/` | Candidaturas board | Keep as a real board destination; do **not** redirect it to Visão geral. |
| `#/perfil` | Perfil tab | Clean-Personal default. |
| `#/perfil?section=documentos` | Perfil + Documentos expanded and focused | Legacy `#/documentos`. |
| `#/perfil?section=fontes` | Perfil + Fontes expanded and focused | Legacy `#/fontes`. |
| `#/?analysis=open` | Candidaturas + analysis panel focused | Legacy `#/grader`; optional job picker remains inside the panel. |
| `#/vagas/:id` | Job detail | Unchanged; `parseRouteId` still matches. |

Migration rules for Engineering:

1. Treat a missing explicit hash as an **entry**, not as `#/`: `currentRoute()` currently derives `#/index.html`/`#/demo.html` from `pathname` (`app.tsx:39-41`). Apply `journey.defaultRoute` only when `window.location.hash` is empty or is a pathname-derived entry; an explicit `#/` always opens the board. Update `use-onboarding-state.ts:83-91` accordingly.
2. Legacy aliases resolve with `history.replaceState` (not a hash assignment) plus a dismissible `Banner` explaining the new location. Otherwise Back re-triggers the alias. Keep the aliases permanently; they are cheap and used by existing tests (`tests/e2e/t018-preparation.mjs:193`).
3. Canonicalize before computing `aria-current`, `data-state` and `lockedRouteReason`: `#/perfil?section=*` marks **Perfil** active, `#/?analysis=open` marks **Candidaturas** active, and any `#/vagas/:id` marks Candidaturas active as today (`app.tsx:190-192`).
4. Extend `getRouteLockReason` (`onboarding-journey.ts:116-124`) to the new canonical URLs *and* keep legacy strings during migration; a locked deep link keeps the existing warning banner + Perfil fallback.
5. Point `OnboardingStep.href` (`onboarding-journey.ts:105-110`) at canonical URLs: documents → Perfil/Documentos, analysis-sources → Perfil/Fontes, applications → `#/`. Do not change step count, labels, weights or `percent` in this task; `BoardHeader.defaultHref` follows `journey.defaultRoute`.

Unlock mapping (keys and `LOCK_REASONS` texts unchanged):

| Key | Current gate | New gate |
|---|---|---|
| `documents` | Documentos tab | Documentos section in Perfil; blocked section shows reason |
| `grader` | Análise de currículo tab | Analysis action/panel in Candidaturas; absent without `evaluationRepository` |
| `sources` | Fontes tab | Fontes controls in Perfil; summary and lock reason always visible |
| `applications` | Candidaturas tab | Candidaturas tab **and** Visão geral; Perfil is never gated by it |

Demo reset must restore the shell, collapsed sections and closed analysis panel; no section state in `.local-data`.

## 6. Risks and mitigations

| Risk | Mitigation / owner |
|---|---|
| Perfil becomes too long; 390 × 844 scroll and focus order suffer | Extract Documentos/Fontes into small components instead of growing `profile-library.tsx` (already 433 lines, above the 350-line guardrail). Design owns the annotated flow; QA checks focus and no horizontal overflow. |
| “Analisar sem salvar” lost if analysis is only per job | Keep the global action and the existing optional job picker; QA covers both modes. |
| D-034 lands every unlocked Demo user on a placeholder | Shell has one prominent CTA and a clear “Em preparação” badge; PO validates in the 390 × 844 prototype. Escalate rather than silently changing the default. |
| Redirect loops / broken Back button | `replaceState` for aliases; keep `#/` as a terminal board route; add tests for Back and for explicit vs entry hash. |
| `aria-current`/locked-state regressions | Canonicalize routes once in a helper; reuse the existing locked `span role="link" aria-disabled` pattern; QA derives keyboard and screen-reader cases. |
| T-061 contradictions leak into T-063 as numbers | Shell reads no data and fires no events; PO keeps T-061 in revisão until E1, `—` vs `0`, labels and V4 are fixed. |
| Two entry points for analysis drift | Reuse `StandaloneGraderView`/`CurriculumAnalysis` unchanged; the tab is removed, not the component. |
| Legacy CTA copy still says “aba de Candidaturas” | Update `ProfileCompletionCard` and `ProfileSourcesCard` copy to section-aware wording without changing the approved label map. |

## 7. Alternatives evaluated

- **Rodrigo's suggestion (accepted with refinements):** order Visão geral → Candidaturas → Perfil; analysis as action, Fontes/Documentos inside Perfil. Refinement: global analysis action retained, and Fontes/Documentos are visible sections with expandable controls rather than fully collapsed accordions.
- **Keep all five tabs, only reorder:** rejected — support surfaces keep competing for attention and the requested reduction in tab count does not happen.
- **Overflow “Mais” menu:** rejected — hides unlock reasons, adds a click and is worse on mobile.
- **Single “Configurações” tab for Documentos + Fontes:** rejected — still a tab, conflates onboarding with settings and breaks the T-041 progressive journey labels.
- **Hide Visão geral until T-061 is accepted and keep `#/` as default:** rejected — conflicts with D-034; the shell honours the decision without anticipating metrics.
- **Ship the T-061 numbers now:** rejected — the brief was returned for revision; it would turn unvalidated hypotheses into displayed facts.

## 8. What is missing for PO to convert this into an executable spec

1. Accepted revision of T-061: E1 recomputed under D-032, `—` × `0` rule unified, `showZero`, `ActivityLog` ordering, trend rule, V4/`firstObservedAt`, D-013 next-decisions queue and T-022/D-014 labels; success metric with segment, denominator and execution.
2. D-033 instrumentation contract: payload, retention, local persistence, no PII, and explicit event names — before any event fires.
3. Design flow annotated with active/locked/absent tab states, section entry points, focus order, 390 × 844 prototype and the shell layout.
4. Engineering route contract from §5, canonicalization helper, unlock wiring, file-split plan under 350 lines, and legacy-redirect tests.
5. QA matrix covering empty/partial/locked states, legacy deep links, Back button, keyboard/focus, mobile, Demo reset.
6. PO acceptance of the shell as the explicit temporary alternative and its exit criterion. This document is a decision, not an accepted spec.

## 9. Evidence and limitations

Read: `T-063.md`; `T-061.md` (D-032/D-033/D-034); T-061 brief; `career-navigation.tsx`; `app.tsx`; `onboarding-journey.ts`; `use-onboarding-state.ts`; `profile-library.tsx`; `documents-list-section.tsx`; `profile-sources-card.tsx`; `profile-completion-card.tsx`; `job-sources.tsx`; `standalone-grader-view.tsx`; `curriculum-analysis.tsx`; `board-header.tsx`; `job-detail.tsx`; route tests and the T-022/D-014 language map. No runtime verification, participants or telemetry were used; no files other than this artifact were written.
