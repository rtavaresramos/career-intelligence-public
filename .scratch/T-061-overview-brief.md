# T-061 · Product brief — Usage and applications overview

- Role: `gerente-produto` (Rodrigo Labs) · `2026-11-29` · Pass 3 — targeted adjustments after the independent review requested additional validation, not a broad return.
- Deliverable: brief/spec proposal for PO acceptance. No code, task card, board, decision record, activity, `.local-data`, `.env` or server was changed.
- Status: T-061 remains under review. T-063 owns the interim shell; the real view below is future implementation work.
- Decisions in force: **D-032** (“Vagas em andamento” = final preparation + submitted stages); **D-033** (daily/weekly target with two local events); **D-034** (`#/visao-geral` is the post-onboarding default); **D-035** (first tab with an “Em preparação” shell until this spec is accepted). These are not reopened here.
- Modes: **Personal** = local BFF + SQLite in `$CAREER_INTELLIGENCE_DATA_DIR` or `~/.career-intelligence/career.db`; **Demo** = `localStorage` with prefix `ci_demo_v1:`, no server.
- All numbers below are **provisional until implementation**: they are computed from the current seed/snapshot and a fixed `agora = 2026-11-29`, not from a running screen.

## 1. Audience and problem

Rodrigo, during job search: (a) a quick check before choosing the next step; (b) funnel follow-up; (c) product demonstration in Demo without touching personal data.

Today the situation is only readable inside the Board: eight columns show stock by stage (`src/components/job-board.tsx:112-143`) and the table counts events per job (`src/components/job-table.tsx:133,150`). There is no entry view answering “how many jobs are in progress, what needs a decision and what happened in the period?” before entering the Board. Direction requested that first module in T-021 and approved the v2 prototype in D-013/T-021 (`prototipos/README.md:11,21`), including a **next-decisions queue** that must be preserved.

## 2. Evidence from code and local data

Read-only inventory of `.local-data/career.db` (aggregates/keys only; no `.env` values and no profile content), `2026-11-29`:

| Source | Observed local state |
|---|---|
| `job_applications`, `status_events`, `evaluation_snapshots`, `preference_signals`, `job_discovery_attempts` | 0 rows each |
| `profile_state` | 1 saved document, 2 active documents, 6 evidence items, `targetRole`/background/preferences filled |
| `job_source_preferences` | 1 active source (`linkedin`) |

Demo: `src/domain/seed.ts:3-211` has 5 synthetic jobs in `Para avaliar`, `Em preparo`, `Aplicado`, `Entrevista` and `Oferta`; 11 `statusEvents` with ISO timestamps; 3 `appliedAt` values (`2026-11-03`, `11-14`, `11-19`). `DemoProfileRepository` starts empty (`src/adapters/demo-profile.ts:7`) and `DemoEvaluationRepository` has no snapshots (`src/adapters/demo-evaluations.ts:8`); reset restores the seed (`src/adapters/demo-storage.ts:305-315`). To keep E8 = 0 after reset, `DemoEvaluationRepository.clear()` (`src/adapters/demo-evaluations.ts:44-46`) must be called in `handleResetDemo` (`src/hooks/use-application-actions.ts:121-134`); the current hook does not call it.

Contracts: eight canonical stages and `StatusEvent.occurredAt` in `src/domain/types.ts:6-15,20-27`; `appliedAt/downloadedAt/statusEvents` in `:29-43`. Manual send confirmation writes `appliedAt` and an event in `src/domain/application-preparation.ts:20-43` and persists them in `server/job-preparation.mjs:19-24` (not `server/db.mjs:277-325`). Job creation writes an initial event (`server/db.mjs:201-245`) and `listApplications` hydrates events (`:142-178`). `job_discovery_attempts.attempted_at` is **epoch em milissegundos** (integer), not ISO; the scheduled interval uses `DAY_MS` (`server/discovery.mjs:44`, defined at `:5`; `server/discovery-schedule.mjs:2-6,18-20`). `statusLabel()` is the approved presentation mapping (`src/components/status-meta.ts:31,62`; `linguagem-slice-1.md:19`).

No product telemetry exists: `package.json` declares no analytics SDK, `server/logger.mjs:1-14` only allows `/api/*` routes, and the frontend swaps hash routes (`src/app.tsx`). The approved language map (`linguagem-slice-1.md:9-21,56,97`, D-014) fixes “Vagas em andamento”, “Para avaliar”, “Aguardando confirmação”, “Em entrevista ou com oferta”, “Ver candidaturas” and “Nenhuma vaga salva”.

## 3. Hypothesis (explicitly not a measured result)

H1: an entry view combining current stock, period activity and a next-actions queue reduces the number of screens between “what is my situation?” and the next action. H2: separating **stock** from **events** and showing `—` instead of an invented trend prevents false confidence. H3: D-033’s daily/weekly target is achievable; it remains a target until the two local events exist. H1–H3 are hypotheses with low confidence; D-032/D-033/D-034/D-035 are decisions, not hypotheses.

## 4. Success metric — closed definition

| Field | Definition |
|---|---|
| Execution | Single-user local pilot with an instrumented build (Personal BFF for Rodrigo; Demo with synthetic data for participants). No SDK, external endpoint or server-side collection. |
| Segment | Active job seekers with the journey unlocked and at least one saved job or one saved document. Clean onboarding and locked-journey sessions are excluded from the frequency denominator. |
| What counts as use | `overview_view` fires on a hash transition into `#/visao-geral` with at least one tab visible, deduplicated by `visitId`; re-renders, window/filter changes and background refreshes reuse the same `visitId`. `overview_next_action` fires **once per visit**, on the **first** real exit (`board`/`detail`/`document`); later exits in the same visit are ignored. Queue rows and activity/stat drilldowns to `#/vagas/:id` count as `detail`; the job ID stays in the route only. The shell “Em preparação” fires no events. |
| Denominator — frequency | Eligible observed days in the window: `min(windowDays, daysSince(firstObservedAt) + 1)`, capped by pilot duration. `daysSince` compares **UTC `YYYY-MM-DD` buckets** (§9), not elapsed 24 h periods. A day counts when it has ≥1 valid `overview_view`. |
| Denominator — conversion | Valid `overview_view` events in the window; the numerator is views whose **first** real exit is one valid `overview_next_action`. |
| Primary acceptance threshold | In a moderated test with **5 participants**, ≥4 answer “quantas vagas preciso decidir?” and reach the Board unaided starting from Visão geral. |
| Instrumented hypotheses (not facts) | ≥1 active day per rolling 7 days for the segment; `nextActions / views ≥ 60%` in 30 days. PO validates thresholds after the pilot. |
| Guardrails | Zero extra click to the Board from the overview; 0 company/role/job IDs in usage payloads; 0 `check:demo-bundle` violations after `build:demo` then `check:demo-bundle`; 100% interactive controls from UI Lab; every changed file ≤350 lines. |

Test plan: five participants, synthetic Demo seed, three prompts in order — “quantas vagas preciso decidir?”, “qual é a próxima ação?”, “abra o Board”. Record first click, help requested, errors, task completion and duration; repeat with 390 × 844 and keyboard only. Notes contain no PII. Results are recorded as evidence by QA/PO; no participant has been observed in this brief.

## 5. Definitions and recalculated numbers

Window selector: 7/30/90 days; default 30. Windows are inclusive `[now - N days, now]`. `now` is **injected** into the calculation module (BFF clock in Personal; the same clock factory in Demo/test), never read directly inside metric functions. Tests fix `now` at boundaries and at ±1 ms. Timestamps more than 120 s in the future are invalid for event counts **and for `firstObservedAt`**, and produce “Verifique a data/hora do dispositivo”; they are not converted to zero.

### 5.1 Stock (snapshot, independent of the window)

| ID | Metric | Population / denominator | Source | Demo (provisional) | Personal snapshot (provisional) |
|---|---|---|---|---|---|
| E1 | Vagas em andamento | D-032 stages `Aguardando confirmação`, `Aplicado`, `Entrevista`, `Oferta`; count | `JobApplication.status` | **3** | 0 |
| E2 | Para avaliar | `status = Para avaliar`; count | `JobApplication.status` | 1 | 0 |
| E3 | Aguardando confirmação | `status = Aguardando confirmação`; count | `JobApplication.status` | 0 | 0 |
| E4 | Em entrevista ou com oferta | `status ∈ {Entrevista, Oferta}`; count | `JobApplication.status` | 2 | 0 |
| E5 | Total per stage | All 8 canonical stages, including zeros; count | `JOB_STATUSES` + `status` | `{1,1,0,1,1,1,0,0}` | all 0 |
| E6 | Documentos salvos | `profile_state.documents`, not `activeDocuments`; count | `ProfileRepository.read()` | 0 | 1 |
| E7 | Evidências registradas | `profile_state.evidence`; count | `ProfileRepository.read()` | 0 | 6 |
| E8 | Análises salvas | Persisted snapshots (Personal) / in-memory (Demo); count | `EvaluationRepository` via BFF aggregate | 0 | 0 |

E1 recalculation under D-032: the old provisional rule `status ∉ {Encerrada, Rejeitada}` produced **5** in Demo. The DEC-T061-03 options produce `pre-send-and-submitted` (selected → **3**), `submitted-onward` (**3**) and `open-until-offer` (**4**); no option preserves 5. The displayed copy must match the selected calculation.

### 5.2 Events (selected window)

| ID | Metric | Population / denominator | Source | Demo (provisional) | Personal snapshot (provisional) |
|---|---|---|---|---|---|
| V1 | Candidaturas enviadas | Distinct jobs with `appliedAt` in window; count; no rate without baseline | `JobApplication.appliedAt`, audited by `statusEvents.toStatus = Aplicado` | 3 | 0 |
| V2 | Movimentações | `statusEvents` with `occurredAt` in window; count | `status_events.occurred_at` / `StatusEvent.occurredAt` | 11 | 0 |
| V3 | Sinais de preferência | `createdAt` in window; count | `preference_signals.created_at` | 0 | 0 |
| V4 | Tentativas de descoberta | `attempted_at` **epoch em milissegundos** in window; count | `job_discovery_attempts` via BFF, `DAY_MS` (`server/discovery.mjs:44`) | **—** (origin unavailable in Demo) | 0 |
| D1 | Frequência de consulta | Valid views / eligible days; see §4 | Local usage aggregate (§8) | — until instrumented | — until instrumented |

`V4` is read-only here: viewing the overview never calls `claim()`. A stale attempt (`now - attempted_at > interval`) keeps its factual count and shows “Atualização pendente; abra Candidaturas”; discovery remains tied to the Board and its scheduled BFF path, not to a hidden write from `#/visao-geral`.

## 6. Zero, unavailable and trend

- **Factual `0`**: source read succeeded and the window is covered, or the metric is a current stock. `Badge` counters explicitly use `showZero`.
- **`—` only when** (i) the origin is not exposed to the view (V4 in Demo; D1 before instrumentation), or (ii) history is insufficient for a comparison. It never replaces a current stock value.
- **Missing baseline**: suppress `trend`, **keep the current value**. `MetricCard` receives `value` and `relativeDate="Histórico insuficiente"`, with no `trend` prop. This resolves the old `:84` × `:98` contradiction.
- **Two distinct labels (§8.10)**: “Sem histórico” is the global header `Badge` when coverage is unknown; “Histórico insuficiente” is the per-card `relativeDate` when the selected window lacks two complete UTC buckets. They are intentional, not synonyms.
- **Read failure**: show `Banner variant="danger"` with “Tentar novamente”; affected metrics become `—`, unaffected sources remain factual. No silent zero.
- **Trend rule**: only when `daysSince(firstObservedAt) ≥ 2 × windowDays` using the UTC-bucket rule in §4/§9, not elapsed 24 h. Otherwise no delta, arrow or percentage is rendered.
- `firstObservedAt` source: earliest trustworthy timestamp among `statusEvents.occurredAt`, `appliedAt`, `preferenceSignals.createdAt` and BFF `attempted_at`, excluding timestamps beyond the 120 s future tolerance, or a dedicated local marker written on the first successful **complete** read — whichever is earlier. Personal stores the marker in SQLite (`overview_observation(first_observed_at TEXT)`), so deleting the oldest job does not erase coverage. Demo stores `ci_demo_v1:overview-first-observed`; reset clears it. If no marker and no trustworthy event exists, coverage is unknown and trend stays `—`.

## 7. Navigation — decided, not an open hypothesis

Visão geral is the **first tab** and the default after onboarding (D-034/D-035); clean Personal still starts at `#/perfil`, and an explicit `#/` opens the Board directly — no redirect and no notice. The tab inherits `unlocks.applications` with the existing locked `span role="link" aria-disabled` pattern and `LOCK_REASONS.applications`. Until this spec is accepted, the route keeps the shell — title “Visão geral”, `Badge` “Em preparação”, `role="status"` notice and exits “Ver candidaturas”/“Abrir Perfil” — with no KPI, `0`, `—`, skeleton number or usage event. Acceptance replaces only the shell content in the same route; no second navigation change and no redirect to `#/`. Legacy aliases follow T-063/D-035 with `replaceState` plus an informative `role="status"` notice; their target uses `?secao=documentos|fontes` (`src/domain/career-routes.ts:35-46`), the executable default proposed for PO ratification, never the English `section` spelling.

## 8. Screen specification (UI Lab components)

1. Casca: `BoardHeader` + `CareerNavigation` (`<nav>` with real links, not `tablist`) + `Banner` for Demo/errors.
2. Header: title “Visão geral”, `FilterPills` (7/30/90 dias), `Badge` “Sem histórico” only when coverage is unknown.
3. KPIs: `MetricCard variant="hero"` for E1 “Vagas em andamento”; secondary for E2 “Para avaliar”, V1 “Candidaturas enviadas”, V2 “Movimentações”. Current value is always shown; `trend` is omitted per §6.
4. **Next-decisions queue** restored from T-021/D-013 (up to 5 rows, “Ordenado por ação pendente · clique para resolver”): `Aguardando confirmação → Confirmar`, `Em preparo with documents → Gerar CV`, `Em preparo without readable source → Recuperar`, `Para avaliar → Decidir`, `Entrevista/Oferta → Ver vaga`. Tie-break: most recent `occurredAt` desc, then `createdAt` desc. Labels and destination come from the approved prototype; clicking a row opens `#/vagas/:id` and emits `overview_next_action` with `target: "detail"`. Empty: `EmptyState` “Nenhuma ação pendente” + “Ver candidaturas”. Removing this queue later is a scope change to escalate to Direction, not a PM decision.
5. Pipeline: `StatBar` with the 8 `E5` items, labels/exposed names from `statusLabel`. `onSelect` sends `#/?status=<canonical>` and filters the Board; when applications are locked, no `onSelect` is passed. Executable default: `max = 99` (`99+` ceiling); a different `item.max` above 99 needs PO ratification and is not an open decision here.
6. Activity: `ActivityLog` receives entries **sorted by `occurredAt` descending** before `maxEntries=5` (the seed array is ascending, so slicing first would show the oldest). `timestamp = occurredAt`, `scope="local"`, message `Empresa · statusLabel(from) → statusLabel(to)`, no `code` with internal IDs; `emptyFallback={<EmptyState/>}`.
7. Base block: `Card` with `Badge count showZero` for E6/E7/E8 and real links to `#/perfil?secao=documentos`/`#/grader` (subject to their unlocks); the documents link is canonical — no redirect and no old-route notice.
8. Action: `Button variant="glass-accent"` “Ver candidaturas” → `#/`; Demo keeps “Resetar demo”. Loading uses `Skeleton`; failure uses `Banner variant="danger"` + “Tentar novamente”.
9. No native `<button>/<select>/<input>` written in the app, no `alert/confirm/prompt`, 4 px grid, tabular numbers, visible focus and `prefers-reduced-motion`. QA exception: the UI Lab `StatBar` renders `<button>` internally (`packages/ui/src/components/ui/stat-bar.tsx:83`); that is not a violation.

Empty Personal: `EmptyState` “Nenhuma vaga salva” + “Adicionar vaga” (unlocked) and secondary “Ver candidaturas”; E6=1/E7=6 remain factual; E8=0 links to analysis; V1/V2=0 with “Sem movimentações no período”; comparisons suppressed. Partial: show what was read, mark missing modules “Sem dados”, never convert a gap to `0`. Mobile (<640 px, verified at 390 × 844): KPIs in one column (two from `sm+`), `StatBar`/`FilterPills` wrap, log capped at 5, CTA below KPIs, focus order equals visual order, no information by color alone. Demo: all numbers come from `createDemoSeed()` and in-memory state, no SQLite/`.env`/`personal_*` read, and bundle stays at 0 violations.

### 8.10 Copy canônico — single executable set

| String | Scope | Use / component |
|---|---|---|
| “Visão geral” | Global | Page and shell title; first tab label. |
| “Em preparação” | Global shell | Interim T-063 `Badge`; no KPI, `0`, `—` or usage event. |
| “Sem histórico” | Global header | `Badge` only when coverage is unknown (no marker and no trustworthy event). |
| “Histórico insuficiente” | Per card | `relativeDate` when the selected window lacks two complete UTC buckets; current value stays, `trend` omitted. |
| “Sem dados” | Per module | Partial-read fallback; never replaces a successful source with `0`. |
| “Sem movimentações no período” | Per event group | V1/V2 empty in the selected window. |
| “Origem indisponível no Demo” | Per metric | V4 `—` in Demo; never `0`. |
| “Verifique a data/hora do dispositivo” | Global notice | Timestamp beyond the 120 s future tolerance; event excluded. |
| “Atualização pendente; abra Candidaturas” | Per metric | Stale V4; factual count kept. |
| “Tentar novamente” | Global error action | `Banner variant="danger"`. |
| “Ordenado por ação pendente · clique para resolver” | Queue header | Restored D-013 queue. |
| `Aguardando confirmação → Confirmar`; `Em preparo → Gerar CV` or `Recuperar`; `Para avaliar → Decidir`; `Entrevista/Oferta → Ver vaga` | Queue rows | Approved action labels/destinations; D-014 terms. |
| “Nenhuma ação pendente” | Queue empty | `EmptyState` + “Ver candidaturas”. |
| “Ver candidaturas” | Global action | Overview CTA and queue-empty secondary; `#/`. |
| “Abrir Perfil” | Global shell exit | Interim shell link. |
| “Nenhuma vaga salva” / “Adicionar vaga” | Empty Personal | D-014 labels. |
| “Resetar demo” | Demo action | Reset control; clears usage, marker and evaluation snapshots. |
| “quantas vagas preciso decidir?” / “qual é a próxima ação?” / “abra o Board” | Moderator script only | Test prompts in §4, not UI copy. |

All new copy is listed here and in §12 as PO ratification defaults; no other label is introduced by this brief.

## 9. Instrumentation contract (D-033)

Emitted event (in memory only, before aggregation):

```ts
type OverviewEvent = {
  schemaVersion: 1;
  event: 'overview_view' | 'overview_next_action';
  occurredAt: string; // ISO UTC, injected clock
  surface: 'visao-geral';
  visitId: string; // opaque UUID, one per real entry; never a job/application ID
  windowDays: 7 | 30 | 90;
  target?: 'board' | 'detail' | 'document'; // only on the first overview_next_action of a visit
};
```

Forbidden in any event/persisted row: `applicationId`, company, role, person name, email, file name, free text. `detail` means a queue row or activity/stat drilldown opening `#/vagas/:id`; the job ID stays in the route only and is never copied into the payload. The aggregator accepts at most one `overview_next_action` per `visitId`; duplicates from later exits in the same visit are dropped.

Persisted aggregate (no raw events):

```ts
type OverviewUsageDay = {
  schemaVersion: 1;
  mode: 'personal' | 'demo';
  day: 'YYYY-MM-DD'; // UTC
  views: number;
  nextActions: { board: number; detail: number; document: number };
};
```

Personal: SQLite tables `overview_usage_daily(day TEXT PRIMARY KEY, views INTEGER, next_board INTEGER, next_detail INTEGER, next_document INTEGER)` and `overview_observation(first_observed_at TEXT)` in the same local DB. Demo: `localStorage['ci_demo_v1:overview-usage']` and `ci_demo_v1:overview-first-observed`. Both stores are created idempotently (`CREATE TABLE IF NOT EXISTS` / safe key init) and pruned on read and write. Retention: rolling 90 days, no sync, export outside the local machine, or analytics vendor; stale or malformed markers are removed. “Resetar demo” clears usage plus `ci_demo_v1:overview-first-observed`, calls `DemoEvaluationRepository.clear()` so E8 returns to 0, and restores the seed values in §5. D1 uses the §4 formula with UTC `YYYY-MM-DD` buckets; thresholds there are hypotheses, not measured outcomes.

## 10. Engineering constraints to carry into the spec

- `GET /api/overview` is a read-only BFF aggregate for E1–E8, V1–V4, coverage, `firstObservedAt` and the queue. E8 uses one `EvaluationRepository.countAll(): Promise<number>` call in the BFF (add the method to `src/domain/grader/schema.ts:89-92`) instead of N client calls; Demo uses in-memory repositories and makes no call. `DemoEvaluationRepository.clear()` (`src/adapters/demo-evaluations.ts:44-46`) is called by `handleResetDemo` (`src/hooks/use-application-actions.ts:121-134`) so E8 is 0 after reset.
- Add `/api/overview` to `ALLOWED_ROUTES` and `normalizeRouteForLog()` in `server/logger.mjs:1-31`; add `'/api/overview'` to `FORBIDDEN_PATTERNS` in `scripts/check-demo-bundle.mjs:8-26`. Run `npm run build:demo` immediately before `npm run check:demo-bundle` (`package.json:9-10`) so the guard scans a fresh `dist-demo/`; `/api/unknown` must remain the fallback, not an accepted route.
- `V4` converts `attempted_at` from **epoch em milissegundos** using `DAY_MS` (`server/discovery.mjs:44`, defined at `:5`; `server/discovery-schedule.mjs:2-6`) before window comparison; `appliedAt` citation is `server/job-preparation.mjs:19-24`.
- Calculation is a pure module with injected `now`, clock factory and source adapters; tests cover window boundaries, skew, partial failures and missing baselines without `Date.now()` inside the module.
- Stale discovery is reported but never triggers a write from the overview.
- Guardrail wording: **every changed file must end at ≤350 lines**. Existing debt is recorded, not denied: `profile.ts` (358) already exceeds it; `job-board.tsx` (350) is at the limit; `profile-library.tsx` (313) and `app.tsx` (306) are near it. Split before adding to any of them; any exception requires explicit PO + Engineering approval, with no net line increase.
- `overview_observation`, `overview_usage_daily` and `ci_demo_v1:overview-first-observed` are created idempotently and pruned on read/write; migration and prune evidence is required in §11.

## 11. QA scenario matrix — evidence to capture

| # | Scenario / test data | Expected result | Evidence |
|---|---|---|---|
| Q1 | Factual zero: Personal snapshot, sources read OK | E1=0, E2=0, E3=0, E4=0, E5=`{0,0,0,0,0,0,0,0}`, E6=1, E7=6; `0` visible in `Badge showZero` | Unit assertions + screenshot |
| Q2 | Baseline missing: one valid current value, no prior UTC bucket | Value preserved, `trend` prop absent, “Histórico insuficiente” | Component test + DOM snapshot |
| Q3 | Origin unavailable: V4 in Demo | `—` + “Origem indisponível no Demo”; never 0 | Demo screenshot + test |
| Q4 | Partial failure: one repository throws, others succeed | `Banner` + “Tentar novamente”; affected metric `—`, others factual | Adapter test + screenshot |
| Q5 | Boundary 7 days: event at `now-7d` and `now-7d-1ms` | First counted, second excluded; inclusive window | Fixed-clock unit test |
| Q6 | Boundaries 30/90 days: same pair at both edges | Same inclusive rule; selector updates counts | Fixed-clock unit test |
| Q7 | Skew: event at `now+121s` | Excluded from event counts and `firstObservedAt`; “Verifique a data/hora do dispositivo” | Fixed-clock unit test |
| Q8 | Coverage/trend: `daysSince(firstObservedAt)` at `2×window` vs `2×window-1` UTC buckets | Trend only in the first case | Coverage test |
| Q9 | V4 in Personal: `attempted_at` in epoch em milissegundos inside window, then stale | Correct count; stale keeps count + “Atualização pendente; abra Candidaturas”; no `claim()` | BFF test + spy |
| Q10 | E8: two jobs with snapshots, then reset Demo | Personal: one BFF `countAll()` call; after reset Demo E8=0 via `clear()`; no `/api/overview` string in fresh bundle | Network spy + `build:demo` → `check:demo-bundle` output |
| Q11 | ActivityLog with seed events ascending | Five most recent first, no internal IDs | Component test + screenshot |
| Q12 | Badge zero and ceiling | `showZero` renders 0; `StatBar max=99` renders `99+`; above 99 only after PO ratification | Component test |
| Q13 | Mobile 390 × 844 | No page overflow (`scrollWidth <= innerWidth`), wrap, focus order | Chrome capture + measurement |
| Q14 | Reset Demo after usage | Seed numbers restored; usage, observation marker and evaluation snapshots cleared; shell when no hash | E2E reset test |
| Q15 | Locked journey + deep links | Overview inherits lock; clean Personal `#/perfil`; explicit `#/` opens Board with no redirect and no notice; “Ver documentos” opens `#/perfil?secao=documentos` with no legacy-route notice; aliases use `replaceState` + notice and `?secao=` | E2E route test |
| Q16 | Allowlist: `/api/overview` vs `/api/unknown` | First logged as `/api/overview`; second normalized to `/api/unknown` and not accepted as a real route | Logger unit test |
| Q17 | Fresh bundle guard: `build:demo` then `check:demo-bundle` | Fresh `dist-demo/` scanned; stale artifact cannot pass | Script output + timestamp |
| Q18 | Payload PII + retention: aggregate with a 91-day row and a payload containing job ID/company | No PII in event or persisted row; row older than 90 days pruned on read/write | BFF/localStorage test + payload diff |
| Q19 | Delete oldest job after `firstObservedAt` marker exists | Coverage preserved by `overview_observation` or the Demo marker; trend denominator unchanged | BFF + E2E test |
| Q20 | `StatBar.onSelect` unlocked vs locked | Unlocked sends `#/?status=<canonical>` and filters Board; locked passes no `onSelect` | Component + route test |
| Q21 | Dedup `overview_view`: re-render, filter/window change, back to same hash without real re-entry | One event per `visitId`; only a new hash entry creates a new visit | Event spy |
| Q22 | Multiple exits in one visit | Only the first real exit emits `overview_next_action`; later exits ignored | Event spy |
| Q23 | D1 denominator: `now=2026-11-30`, `firstObservedAt=2026-11-28T23:30Z`, views on `11-29T00:01Z` and `11-30T00:01Z` | UTC buckets with the past marker give 3 eligible days, not 1 elapsed 24 h window | Fixed-clock unit test |
| Q24 | Migration/prune: fresh DB, repeated init, malformed or stale `overview-first-observed` | `CREATE TABLE IF NOT EXISTS` idempotent; stale/malformed marker removed; no duplicate error | Migration test |

## 12. Handoff and residual decisions

To the PO: accept this spec as the exit criterion for the T-063 shell; validate §4 thresholds and the restored queue from D-013. No Direction decision remains open for T-061 — D-032/D-033/D-034/D-035 closed the three original pendencies, and no item in this pass depends on Rodrigo. The following are **padrão proposto, sujeito apenas à ratificação do PO**; each already has one executable value in the body and is not an open decision: endpoint `GET /api/overview` plus logger/bundle allowlists and `build:demo` before `check:demo-bundle`; `overview_observation(first_observed_at TEXT)` and `overview_usage_daily` with idempotent creation and 90-day prune; `ci_demo_v1:overview-first-observed` with the same prune/reset rule; injected clock from one factory in Personal/Demo/test; 120 s future-skew tolerance and UTC `YYYY-MM-DD` buckets; first-exit-per-`visitId` counting; the copy set in §8.10; `StatBar max = 99` default; alias spelling `?secao=`. Participant recruitment is operational, not a product decision. Prototype waiver: the navigable FigCraft prototype was not updated — D-013 plus the T-063 shell are sufficient evidence of intent; visual validation of the real screen (KPI, queue and `StatBar` rendering at 390 × 844, actual focus order and contrast) stays with implementation and is explicitly without evidence here. If anyone proposes removing the next-decisions queue, record it as a scope change and escalate to Direction rather than deciding it here.

## 13. Verification and limitations

Read: full T-061 card and review history, including the 2ª-passagem parecer at line 39, D-032–D-035, T-021/T-022/T-063 cards, the returned brief, approved prototype metadata/text nodes, language map, local DB counts, cited source files and UI Lab component APIs. Line counts were re-verified as `profile-library.tsx` 313, `job-board.tsx` 350, `app.tsx` 306 and `profile.ts` 358. No server was started or stopped; no participant was observed; no telemetry exists; numbers are seed-derived and remain provisional until an implementation reproduces them. This artifact does not implement a screen, update the card/board/decisions or make a commit.
